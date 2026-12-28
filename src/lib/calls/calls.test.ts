import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

process.env.PRACTICE_DELAY_MS = "0";
const { all, one, run } = await import("../db.ts");
const store = await import("../notes/store.ts");
const pipeline = await import("../notes/pipeline.ts");
const { getBrief, countWords } = await import("./brief.ts");
const { combine, rankFeedback, rankMessage } = await import("./priority.ts");
const queue = await import("./queue.ts");
type Outcome = import("./types.ts").CallOutcome;

const settings = ["GOOD_NEWS_DELAY_MINUTES", "IGNORE_CALL_HOURS", "MAX_ATTEMPTS"];
beforeEach(() => {
  settings.forEach((name) => delete process.env[name]);
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const now = new Date();
const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const AMAN = 1, DEV = 2, KABIR = 4, NEHA = 5, SARA = 8;
const parentOf = (student: number) => Number(one("SELECT guardian_id FROM students WHERE id = ?", student)!.guardian_id);

let clock = 0;
function note(studentId: number, over: Partial<import("../notes/types.ts").NewNote> = {}) {
  store.addNote(null, {
    studentId, heardName: "x", summary: "Did well.", strengths: [], improvements: [], issueTags: [], quotes: [], attention: 0, safety: 0, supported: 1,
    studentSure: true, textSure: true, status: "approved", ...over,
  }, new Date(now.getTime() - 60_000 + ++clock).toISOString());
  return Number(one("SELECT max(id) AS id FROM notes")!.id);
}
function message(students: number[], dueAt: string | null = null, status = "approved") {
  const id = Number(run("INSERT INTO school_messages (text, type, due_at, status, created_at) VALUES ('The board fee is pending.', 'fee', ?, ?, ?)", dueAt, status, now.toISOString()).lastInsertRowid);
  students.forEach((s) => run("INSERT INTO message_targets VALUES (?, ?)", id, s));
  return id;
}
const outcome = (over: Partial<Outcome> = {}): Outcome => ({ delivered: true, needsTeacher: false, reason: null, replyType: "agreed", summary: "Will help.", transcript: "[]", questions: [], ...over });
const calls = (at = now) => queue.listQueue(at);
const status = (id: number) => one("SELECT status FROM call_jobs WHERE id = ?", id)!.status;
function ringKabir() {
  queue.queueNotes([note(KABIR, { attention: 3 })], now);
  return queue.startCalls(now).started[0];
}
function answerKabir() {
  const id = ringKabir();
  assert.ok(queue.markAnswered(id, "token", now));
  return id;
}

async function approvePractice() {
  const id = await pipeline.createRecording(new Uint8Array([1]), "audio/webm");
  await pipeline.process(id);
  pipeline.chooseTeacher(id, "0");
  await pipeline.process(id);
  await pipeline.changeNote(pipeline.view(id)!.notes.find((n) => n.heardName === "Riya")!.id, { studentId: 6 });
  pipeline.approveClear(id);
  return id;
}

test("the practice class makes the call list in the spec", async () => {
  const id = await approvePractice();
  const list = calls(new Date());
  assert.deepEqual(list.map((c) => [c.guardianName, c.band, c.reason]), [
    ["Farah Khan", "first", "Missed test, 2nd time in 4 weeks"],
    ["Sunita Gupta", "next", "Handwriting, 2nd time in 4 weeks"],
    ["Meera Nair", "next", "Sara: Needs practice"],
    ["Pooja Sharma", "later", "Good feedback"],
  ]);
  assert.deepEqual(list[2].students.toSorted(), ["Dev Nair", "Sara Nair"], "Sara and Dev share one call");
  assert.ok(!list.some((c) => c.students.includes("Neha Joshi")), "a safety concern is never called");
  assert.match(getBrief(list[3].id), /18 out of 20/);
  pipeline.approveClear(id);
  queue.queueNotes(pipeline.view(id)!.notes.filter((n) => n.status === "approved").map((n) => n.id));
  assert.deepEqual(calls(new Date()), list, "approving again changes nothing");
});

test("bands and priority follow the spec", () => {
  assert.deepEqual([2.5, 2.49, 1.25, 1.24].map((a) => rankFeedback(a, 0).band), ["first", "next", "next", "later"]);
  assert.equal(rankFeedback(3, 1).priority, 70);
  assert.equal(rankFeedback(3, 9).priority, 90, "repeats count at most three times");
  assert.equal(rankMessage(null, now).band, "next");
  assert.equal(rankMessage(later(23 * 3600).toISOString(), now).band, "first");
  assert.equal(rankMessage(later(25 * 3600).toISOString(), now).band, "next");
  assert.deepEqual(combine([{ band: "later", priority: 90 }, { band: "first", priority: 0 }]), { band: "first", priority: 90 });
});

test("feedback and a fee message make one call with two items", () => {
  queue.queueNotes([note(KABIR, { attention: 3 })], now);
  const fee = message([KABIR, SARA]);
  queue.queueMessage(fee, now);
  queue.queueMessage(fee, now);
  assert.deepEqual(calls().map((c) => c.items.map((i) => i.kind)), [["feedback", "message"], ["message"]]);
});

test("a message moves up as its due time gets close", () => {
  queue.queueNotes([note(AMAN, { attention: 2 })], now);
  queue.queueMessage(message([SARA], later(30 * 3600).toISOString()), now);
  assert.deepEqual(calls().map((c) => c.students[0]), ["Aman Gupta", "Sara Nair"]);
  assert.deepEqual(calls(later(10 * 3600)).map((c) => [c.students[0], c.band]), [["Sara Nair", "first"], ["Aman Gupta", "next"]]);
});

test("nothing unapproved can be queued", () => {
  assert.throws(() => queue.queueNotes([note(KABIR, { status: "draft" })], now), /approved/);
  assert.throws(() => queue.queueNotes([note(KABIR), note(NEHA, { safety: 0.9 })], now), /approved/);
  assert.throws(() => queue.queueMessage(message([KABIR], null, "draft"), now), /approved/);
  assert.deepEqual(calls(), []);
});

test("good news waits when a delay is set, unless something urgent joins it", () => {
  process.env.GOOD_NEWS_DELAY_MINUTES = "60";
  queue.queueNotes([note(DEV)], now);
  assert.equal(calls()[0].earliestAt, later(3600).toISOString());
  assert.deepEqual(queue.startCalls(now), { started: [] });
  queue.queueNotes([note(SARA, { attention: 2 })], now);
  assert.equal(queue.startCalls(now).started.length, 1);
});

test("at most three calls at once, most urgent first", () => {
  queue.queueNotes([note(1), note(3), note(6), note(KABIR, { attention: 4 })], now);
  const { started } = queue.startCalls(now);
  assert.equal(started.length, 3);
  assert.equal(calls().find((c) => c.id === started[0])!.students[0], "Kabir Khan");
  assert.deepEqual(queue.startCalls(now), { started: [], reason: "busy" });
});

test("calls stay inside calling hours", () => {
  process.env.IGNORE_CALL_HOURS = "false";
  queue.queueNotes([note(KABIR)], now);
  const at = (time: string) => new Date(`2027-01-04T${time}:00+05:30`);
  assert.equal(queue.startCalls(at("16:59")).reason, "outside_hours");
  assert.equal(queue.startCalls(at("20:00")).reason, "outside_hours");
  assert.equal(queue.startCalls(at("17:00")).started.length, 1);
});

test("a call that rings out goes back, then stops after three tries", () => {
  const id = ringKabir();
  assert.equal(queue.ringingCall(parentOf(KABIR), later(29)), id);
  assert.equal(queue.ringingCall(parentOf(KABIR), later(31)), null);
  assert.equal(status(id), "waiting");
  assert.deepEqual(queue.startCalls(later(40)).started, [id]);
  queue.releaseStale(later(80));
  queue.startCalls(later(90));
  queue.releaseStale(later(130));
  assert.equal(status(id), "no_answer");
  assert.equal(calls(later(131))[0].attempts, 3);
});

test("a call whose page was closed does not stay stuck", () => {
  const id = answerKabir();
  queue.releaseStale(later(140));
  assert.equal(status(id), "in_call");
  queue.releaseStale(later(151));
  assert.equal(status(id), "waiting");
  assert.equal(queue.finishCall(id, outcome(), later(152)), false, "a late result is ignored");
});

test("only one phone can answer, and only while it rings", () => {
  const id = ringKabir();
  assert.ok(queue.markAnswered(id, "a", now));
  assert.ok(!queue.markAnswered(id, "b", now));
  assert.equal(queue.ringingCall(parentOf(KABIR), now), null);
});

test("a finished call is saved once", () => {
  const id = answerKabir();
  const result = outcome({ questions: [{ studentId: KABIR, text: "When is the retest?" }, { studentId: SARA, text: "And hers?" }] });
  assert.ok(queue.finishCall(id, result, now));
  assert.ok(!queue.finishCall(id, result, now));
  assert.equal(status(id), "done");
  assert.equal(all("SELECT id FROM call_results").length, 1);
  assert.deepEqual(all("SELECT student_id FROM questions").map((q) => q.student_id), [KABIR, null], "another family's child is never linked");
});

test("a wrong person hears nothing and the call is tried again", () => {
  const id = answerKabir();
  queue.finishCall(id, outcome({ delivered: false, replyType: "unclear" }), now);
  assert.equal(status(id), "waiting");
  assert.equal(all("SELECT id FROM call_items WHERE delivered = 1").length, 0);
  assert.ok(!queue.markAnswered(id, "token", now), "the old call cannot be answered again");
});

test("a call that needs the teacher is not retried", () => {
  const id = answerKabir();
  queue.finishCall(id, outcome({ delivered: false, needsTeacher: true, replyType: "upset", reason: "Upset" }), now);
  assert.equal(status(id), "needs_teacher");
  assert.deepEqual(queue.startCalls(now), { started: [] });
});

test("something approved during a call joins the retry, or waits for its own call", () => {
  const first = answerKabir();
  queue.queueMessage(message([KABIR]), now);
  assert.equal(calls().length, 2);
  assert.deepEqual(queue.startCalls(now).started, [], "one parent is never called twice at once");
  queue.finishCall(first, outcome({ delivered: false }), now);
  assert.deepEqual(calls().map((c) => [c.id, c.items.length]), [[first, 2]]);
});

test("a parent who calls first is taken off the list", () => {
  queue.queueNotes([note(KABIR, { attention: 3 })], now);
  const [waiting] = calls();
  const incoming = queue.openIncomingCall(parentOf(KABIR), "t1", now);
  const late = message([KABIR]);
  queue.queueMessage(late, now);
  queue.finishCall(incoming, outcome(), now);
  assert.deepEqual(calls().map((c) => [c.id, c.items.map((i) => i.kind)]), [[waiting.id, ["message"]]], "what they did not hear stays");
  queue.finishCall(queue.openIncomingCall(parentOf(KABIR), "t2", now), outcome(), now);
  assert.deepEqual(calls(), []);
  assert.equal(status(waiting.id), "cancelled");
  queue.queueMessage(late, now);
  assert.deepEqual(calls(), [], "what was heard is not queued again");
});

test("an incoming call that delivers nothing leaves the list alone", () => {
  queue.queueNotes([note(KABIR)], now);
  queue.finishCall(queue.openIncomingCall(parentOf(KABIR), "t", now), outcome({ delivered: false }), now);
  assert.equal(calls().length, 1);
});

test("an answered question joins the next call", () => {
  const id = answerKabir();
  queue.finishCall(id, outcome({ needsTeacher: true, questions: [{ studentId: null, text: "When is the retest?" }] }), now);
  const question = Number(one("SELECT id FROM questions")!.id);
  assert.throws(() => queue.queueAnswer(question, now), /answered/);
  run("UPDATE questions SET answer = 'On Monday.', status = 'answered' WHERE id = ?", question);
  queue.queueAnswer(question, now);
  const next = calls().find((c) => c.status === "waiting")!;
  assert.match(getBrief(next.id, now), /When is the retest.*On Monday\./s);
});

test("the brief has this parent's children only, with the earlier issue and its date", () => {
  queue.queueNotes([note(KABIR, { attention: 3, summary: "Forgot the test again.", improvements: ["Revise chapter 4"], issueTags: ["missed_test"] }), note(SARA, { summary: "Practise fractions." }), note(DEV)], now);
  const [kabir, nair] = calls();
  const brief = getBrief(kabir.id, now);
  assert.match(brief, /Farah Khan/);
  assert.match(brief, /Forgot the test again\./);
  assert.match(brief, /earlier on \d+ \w+: Missed the unit test/);
  assert.doesNotMatch(brief, /Sara|Dev|Aman/);
  assert.match(getBrief(nair.id, now), /Dev Nair[\s\S]*Sara Nair/);
});

test("a long brief stays under 150 words and keeps every item", () => {
  const long = Array.from({ length: 12 }, (_, i) => `Point ${i} is about careful daily practice.`).join(" ");
  queue.queueNotes([note(SARA, { summary: `Fractions first. ${long}`, strengths: [long] }), note(DEV, { summary: `Excellent week. ${long}` })], now);
  queue.queueMessage(message([SARA, DEV]), now);
  const brief = getBrief(calls()[0].id, now);
  assert.ok(countWords(brief) < 150);
  for (const text of ["Fractions first.", "Excellent week.", "School message for Dev Nair and Sara Nair:"]) assert.ok(brief.includes(text), text);
  assert.doesNotMatch(brief, /going well/);
});

test("a parent who calls in can ask about feedback already heard, but not a safety note", () => {
  const id = answerKabir();
  queue.finishCall(id, outcome(), now);
  assert.match(getBrief(queue.openIncomingCall(parentOf(KABIR), "t", now), now), /Did well\./);
  note(NEHA, { status: "teacher_only", safety: 0.9, summary: "Someone is hurting her." });
  const brief = getBrief(queue.openIncomingCall(parentOf(NEHA), "u", now), now);
  assert.match(brief, /^Parent: Prakash Joshi\.\nNo feedback to share about Neha Joshi: if asked, say you don’t have it/);
  assert.doesNotMatch(brief, /hurt/);
});

test("the assistant is told which children it has no feedback about", () => {
  queue.queueNotes([note(DEV, { summary: "Read well." })], now);
  const brief = getBrief(calls()[0].id, now);
  assert.match(brief, /Dev Nair, feedback from .*Read well\./);
  assert.match(brief, /No feedback to share about Sara Nair:/);
  assert.doesNotMatch(brief, /No feedback to share about Dev/);
});

test("a call back at a time that was asked for waits until then", () => {
  const id = answerKabir();
  const at = later(3600).toISOString();
  queue.finishCall(id, outcome({ delivered: false, callAfter: at }), now);
  assert.deepEqual([calls()[0].status, calls()[0].earliestAt], ["waiting", at]);
  assert.deepEqual(queue.startCalls(now), { started: [] });
  // Something urgent joining the call doesn't ring them early either.
  queue.queueNotes([note(KABIR, { attention: 4 })], now);
  assert.deepEqual(queue.startCalls(now), { started: [] });
  assert.equal(queue.listQueue(later(3601))[0].earliestAt, null);
  assert.deepEqual(queue.startCalls(later(3601)).started, [id]);
});
