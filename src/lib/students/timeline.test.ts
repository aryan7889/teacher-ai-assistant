import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { run } = await import("../db.ts");
const queue = await import("../calls/queue.ts");
const messages = await import("../messages/messages.ts");
const store = await import("../notes/store.ts");
const { getTimeline } = await import("./timeline.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const start = Date.now();
const at = (minutes: number) => new Date(start + minutes * 60_000);
const DEV = 2, KABIR = 4, SARA = 8;
const outcome = { delivered: true, needsTeacher: false, reason: null, replyType: "agreed" as const, summary: "Will pay on Monday.", transcript: JSON.stringify([{ role: "user", content: "Yes." }, { role: "bot", content: "The fee is pending." }]), questions: [] };
const send = (studentIds: number[], text = "The fee is pending.") => messages.approveMessage(messages.createMessage({ text, type: "fee", dueAt: null, studentIds }, at(0)).id, at(0));
/** Rings with `startCalls` switched past calling hours, then ends the call. */
function call(minute: number, over: object = {}) {
  process.env.IGNORE_CALL_HOURS = "true";
  const [id] = queue.startCalls(at(minute)).started;
  delete process.env.IGNORE_CALL_HOURS;
  queue.markAnswered(id, `token-${minute}`, at(minute));
  queue.finishCall(id, { ...outcome, ...over }, at(minute + 1));
}
const calls = (id: number) => getTimeline(id)!.timeline.flatMap((entry) => (entry.kind === "call" ? [entry] : []));

test("feedback and replies are in one list, newest first, without the parent's number", () => {
  send([KABIR]);
  call(1, { questions: [{ studentId: KABIR, text: "Can I pay online?" }] });
  const result = getTimeline(KABIR)!;
  assert.deepEqual(result.timeline.map((e) => e.kind).filter((kind) => kind !== "test"), ["call", "note"]);
  assert.deepEqual(result.guardian, { name: "Farah Khan", language: "English" });
  const [entry] = calls(KABIR);
  assert.deepEqual([entry.summary, entry.delivered, entry.topics, entry.questions], ["Will pay on Monday.", true, [{ kind: "message", text: "The fee is pending." }], [{ text: "Can I pay online?", answer: null }]]);
  assert.deepEqual(entry.conversation.map((l) => l.parent), [true, false]);
  assert.doesNotMatch(JSON.stringify(result), /0000000004|pin/i);
});

test("only approved feedback is shown", () => {
  const note = { studentId: KABIR, heardName: "Kabir", summary: "Said he is unsafe.", strengths: [], improvements: [], issueTags: [], quotes: [], attention: 4, safety: 0.9, supported: 1, studentSure: true, textSure: true };
  store.addNote(null, { ...note, status: "teacher_only" });
  store.addNote(null, { ...note, status: "draft" });
  assert.equal(getTimeline(KABIR)!.timeline.filter((e) => e.kind === "note").length, 1);
});

test("a brother's topic and question stay on his own page", () => {
  send([DEV, SARA], "Sports day is on Friday.");
  send([DEV], "Dev's bus fee is due.");
  call(1, { questions: [{ studentId: DEV, text: "How much is the bus?" }, { studentId: null, text: "When is the fair?" }] });
  assert.deepEqual(calls(SARA)[0].topics.map((t) => t.text), ["Sports day is on Friday."]);
  assert.deepEqual(calls(SARA)[0].questions.map((q) => q.text), ["When is the fair?"]);
  assert.equal(calls(DEV)[0].topics.length, 2);
  assert.equal(calls(DEV)[0].questions.length, 2);
});

test("a call that reached somebody else is not shown as heard, and the next one is", () => {
  send([KABIR]);
  call(1, { delivered: false, replyType: "unclear", summary: "Somebody else answered." });
  call(10);
  assert.deepEqual(calls(KABIR).map((c) => [c.summary, c.delivered]), [["Will pay on Monday.", true], ["Somebody else answered.", false]]);
});

test("a parent who never answered is shown, and a waiting call is not", () => {
  send([KABIR]);
  assert.equal(calls(KABIR).length, 0);
  run("UPDATE call_jobs SET status = 'no_answer', started_at = ?", at(5).toISOString());
  assert.deepEqual(calls(KABIR).map((c) => c.summary), [null]);
});

test("tests that were held are in the timeline by date, and coming ones are not", () => {
  const { timeline, record } = getTimeline(KABIR)!;
  assert.deepEqual(timeline.map((e) => e.at), timeline.map((e) => e.at).toSorted().reverse());
  assert.equal(timeline.filter((e) => e.kind === "test").length, 5);
  assert.equal(record.coming.length, 2);
});

test("an unknown student has no timeline", () => {
  assert.equal(getTimeline(999), null);
  assert.equal(getTimeline(NaN), null);
});
