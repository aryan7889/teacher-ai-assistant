import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { run } = await import("../db.ts");
const queue = await import("../calls/queue.ts");
const { maxAttempts, RING_SECONDS } = await import("../calls/settings.ts");
const messages = await import("../messages/messages.ts");
const store = await import("../notes/store.ts");
const home = await import("./home.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

/** 2 pm on a Wednesday in India. */
const now = new Date("2026-12-23T08:30:00Z");
const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const KABIR = 4, NEHA = 5;
const wording = { strengths: [], improvements: [], issueTags: [], quotes: [], attention: 1, safety: 0, supported: 1, studentSure: true, textSure: true };
const outcome = { delivered: true, needsTeacher: false, reason: null, replyType: "agreed" as const, summary: "All fine.", transcript: "", questions: [] };

function callKabirsParent() {
  messages.approveMessage(messages.createMessage({ text: "The fee is pending.", type: "fee", dueAt: null, studentIds: [KABIR] }, now).id, now);
  return queue.startCalls(now).started[0];
}

test("a new class needs nothing", () => {
  assert.deepEqual([home.listNeedsYou(), home.listUnfinished(now)], [[], []]);
});

test("a serious note needs the teacher until it is handled, and never suggests the parent", () => {
  store.addNote(null, { ...wording, studentId: NEHA, heardName: "Neha", summary: "Said someone is hurting her.", safety: 0.9, status: "teacher_only" }, now.toISOString());
  const [{ id }] = store.listPersonal();
  const [item] = home.listNeedsYou();
  assert.deepEqual([item.students, item.guardianName, item.phone], [["Neha Joshi"], null, null]);
  assert.equal(home.setHandled("note", id, true, now), true);
  assert.deepEqual(home.listNeedsYou(), []);
  assert.equal(store.listPersonal().length, 1, "the note itself is kept");
  home.setHandled("note", id, false);
  assert.equal(home.listNeedsYou().length, 1);
  assert.equal(home.setHandled("note", 1, true), false, "an approved note has nothing to handle");
});

test("only calls that went wrong or left a question need the teacher", () => {
  const id = callKabirsParent();
  queue.markAnswered(id, "a", now);
  queue.finishCall(id, outcome, now);
  assert.deepEqual(home.listNeedsYou(), []);
});

test("a parent who is upset, with a question, is one entry", () => {
  const id = callKabirsParent();
  queue.markAnswered(id, "a", now);
  queue.finishCall(id, { ...outcome, needsTeacher: true, reason: "Says the fee is paid.", questions: [{ studentId: KABIR, text: "Can I get a receipt?" }] }, now);
  const [item, ...rest] = home.listNeedsYou();
  assert.equal(rest.length, 0);
  assert.deepEqual([item.callId, item.guardianName, item.reason, item.questions.map((q) => q.text)], [id, "Farah Khan", "Says the fee is paid.", ["Can I get a receipt?"]]);
  home.setHandled("call", id, true, later(60));
  assert.deepEqual(home.listNeedsYou(), []);
});

test("a question alone needs the teacher until it is answered", () => {
  const id = callKabirsParent();
  queue.markAnswered(id, "a", now);
  queue.finishCall(id, { ...outcome, questions: [{ studentId: KABIR, text: "When is the test?" }] }, now);
  assert.equal(home.listNeedsYou().length, 1);
  run("UPDATE questions SET status = 'answered', answer = 'Monday'");
  assert.deepEqual(home.listNeedsYou(), []);
});

test("a parent who never picks up needs the teacher after the last try", () => {
  callKabirsParent();
  let at = now;
  for (let i = 1; i <= maxAttempts(); i++) {
    assert.equal(home.listNeedsYou().length, 0);
    at = new Date(at.getTime() + (RING_SECONDS + 1) * 1000);
    queue.releaseStale(at);
    if (i < maxAttempts()) queue.startCalls(at);
  }
  assert.match(home.listNeedsYou()[0].reason, /reached/);
});

test("unfinished work: notes to approve, message drafts and waiting calls", () => {
  const id = Number(run("INSERT INTO recordings (status, practice, created_at) VALUES ('ready', 1, ?)", now.toISOString()).lastInsertRowid);
  assert.deepEqual(home.listUnfinished(now), [], "a recording with nothing left to approve is finished");
  store.addNote(id, { ...wording, studentId: KABIR, heardName: "Kabir", summary: "Did well.", status: "draft" });
  store.addNote(id, { ...wording, studentId: null, heardName: "Tara", summary: "Did well.", status: "draft" });
  messages.createMessage({ text: "Hello.", type: "general", dueAt: null, studentIds: [KABIR] }, now);
  callKabirsParent();
  messages.approveMessage(messages.createMessage({ text: "Hi.", type: "general", dueAt: null, studentIds: [NEHA] }, now).id, now);
  assert.deepEqual(home.listUnfinished(now).map((u) => (u.kind === "recording" ? u.todo : [u.kind, u.count])), ["2 notes to approve, 1 to check first", ["messages", 1], ["calls", 1]]);
});
