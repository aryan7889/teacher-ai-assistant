import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { run } = await import("../db.ts");
const { getBrief } = await import("../calls/brief.ts");
const { ASKED } = await import("../calls/labels.ts");
const queue = await import("../calls/queue.ts");
const { listNeedsYou } = await import("../home/home.ts");
const messages = await import("../messages/messages.ts");
const { mockScript } = await import("../voice/client/mock.ts");
const { answerQuestion } = await import("./questions.ts");
const { getReport } = await import("./report.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
  process.env.IGNORE_CALL_HOURS = "true";
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  delete process.env.IGNORE_CALL_HOURS;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const start = Date.now();
const at = (minutes: number) => new Date(start + minutes * 60_000);
const AMAN = 1, DEV = 2, KABIR = 4, SARA = 8;
const heard = { delivered: true, needsTeacher: false, reason: null, replyType: "agreed" as const, summary: "Will pay on Monday.", transcript: "[]", questions: [] };
const asked = { ...heard, needsTeacher: true, reason: ASKED, replyType: "asked_question" as const, summary: "Asked about paying.", questions: [{ studentId: KABIR, text: "Can I pay online?" }] };
const send = (studentIds: number[]) => messages.approveMessage(messages.createMessage({ text: "The fee is pending.", type: "fee", dueAt: null, studentIds }, at(0)).id, at(0));
function call(minute: number, outcome: Parameters<typeof queue.finishCall>[1]) {
  const [id] = queue.startCalls(at(minute)).started;
  queue.markAnswered(id, `token-${minute}`, at(minute));
  queue.finishCall(id, outcome, at(minute + 1));
  return id;
}
const counts = (minute: number) => {
  const { reached, notReached, waiting } = getReport(at(minute));
  return [reached, notReached, waiting];
};
const questionId = () => listNeedsYou()[0].questions[0].id;

test("a parent moves from waiting to reached, and their reply is shown", () => {
  send([DEV, SARA]);
  assert.deepEqual(counts(1), [0, 0, 1]);
  const id = call(1, heard);
  assert.deepEqual(counts(3), [1, 0, 0]);
  const { replies, needsYou } = getReport(at(3));
  assert.deepEqual(replies, [{ callId: id, guardianName: "Meera Nair", incoming: false, students: ["Dev Nair", "Sara Nair"], readOn: DEV, summary: "Will pay on Monday.", replyType: "agreed", at: at(2).toISOString() }]);
  assert.deepEqual(needsYou, []);
});

test("a parent who never answered is not reached, needs the teacher, and has no reply", () => {
  send([KABIR]);
  for (let i = 1; i <= 3; i++) {
    queue.startCalls(at(i * 5));
    queue.releaseStale(at(i * 5 + 1));
  }
  const report = getReport(at(20));
  assert.deepEqual([report.reached, report.notReached, report.waiting, report.replies.length], [0, 1, 0, 0]);
  assert.equal(report.needsYou[0].reason, "Couldn’t be reached.");
});

test("somebody else on the phone does not count as reached", () => {
  send([KABIR]);
  call(1, { ...heard, delivered: false, needsTeacher: true, reason: "The person on the phone was upset.", replyType: "upset" });
  assert.deepEqual(counts(3), [0, 1, 0]);
  assert.equal(getReport(at(3)).replies.length, 0);
});

test("each parent counts once, by their latest call", () => {
  send([KABIR]);
  call(1, heard);
  send([KABIR]);
  call(10, heard);
  assert.deepEqual(counts(12), [1, 0, 0]);
  assert.equal(getReport(at(12)).replies.length, 2);
});

test("calls older than a week leave the report", () => {
  send([KABIR]);
  call(1, heard);
  assert.deepEqual(counts(8 * 24 * 60), [0, 0, 0]);
});

test("an answer settles the call and is told in the parent's next one", () => {
  send([KABIR]);
  call(1, asked);
  const id = questionId();
  const result = answerQuestion(id, "  Yes, on the   school website. ", at(3));
  assert.deepEqual(result, { status: 200, question: { id, text: "Can I pay online?", answer: "Yes, on the school website.", status: "answered" } });
  assert.deepEqual(listNeedsYou(), []);
  assert.deepEqual(counts(4), [1, 0, 1]);
  const [next] = queue.startCalls(at(5)).started;
  assert.match(getBrief(next), /Answer to the question “Can I pay online\?”: Yes, on the school website\./);
  assert.equal(answerQuestion(id, "No.", at(6)).status, 409);
});

test("answering one of two questions, or a question from an upset parent, leaves the call with the teacher", () => {
  send([KABIR]);
  call(1, { ...asked, questions: [...asked.questions, { studentId: KABIR, text: "Until when?" }] });
  answerQuestion(questionId(), "Yes.", at(3));
  assert.deepEqual(listNeedsYou()[0].questions.map((q) => q.text), ["Until when?"]);
  answerQuestion(questionId(), "Until Friday.", at(4));
  assert.equal(listNeedsYou().length, 0);

  send([AMAN]);
  run("UPDATE call_jobs SET status = 'cancelled' WHERE status = 'waiting' AND guardian_id = 4");
  call(10, { ...asked, reason: "The person on the phone was upset.", questions: [{ studentId: AMAN, text: "Why?" }] });
  answerQuestion(questionId(), "I will explain.", at(12));
  assert.deepEqual(listNeedsYou().map((n) => [n.reason, n.questions.length]), [["The person on the phone was upset.", 0]]);
});

test("an answer that is empty, too long or names another family's child is refused", () => {
  send([KABIR]);
  call(1, asked);
  const id = questionId();
  for (const bad of [undefined, 5, "  ", "x".repeat(301), "Aman has paid already."]) assert.equal(answerQuestion(id, bad).status, 400);
  assert.equal(answerQuestion(999, "Yes.").status, 404);
  assert.equal(answerQuestion(NaN, "Yes.").status, 404);
  assert.equal(listNeedsYou().length, 1);
});

test("nothing is promised to a parent who has no child in the class any more", () => {
  send([KABIR]);
  call(1, asked);
  const id = questionId();
  run("UPDATE students SET guardian_id = NULL WHERE id = ?", KABIR);
  assert.equal(answerQuestion(id, "Yes.").status, 409);
  assert.equal(listNeedsYou().length, 1);
});

test("a practice parent asks about a fee once, and not again in the call with the answer", () => {
  const said = (brief: string) => mockScript({ guardian_name: "Farah Khan", call_brief: brief, institute_name: "", institute_info: "" }).some(([role, text]) => role === "user" && text.endsWith("?"));
  assert.equal(said("Parent: Farah Khan.\nSchool message for Kabir Khan: The fee is pending."), true);
  assert.equal(said("Parent: Farah Khan.\nSchool message for Kabir Khan: Sports day is on Friday."), false);
  assert.equal(said("Parent: Farah Khan.\nAnswer to the question “Can I pay the fee online?”: Yes.\nSchool message for Kabir Khan: The fee is due."), false);
});
