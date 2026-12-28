import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { all, one, run } = await import("../db.ts");
const { getBrief } = await import("../calls/brief.ts");
const { ASKED } = await import("../calls/labels.ts");
const queue = await import("../calls/queue.ts");
const enquiries = await import("../enquiries/enquiries.ts");
const { listNeedsYou } = await import("../home/home.ts");
const institute = await import("../institute/institute.ts");
const { sampleDetails } = await import("../institute/types.ts");
const { answerQuestion } = await import("../report/questions.ts");
const { mockEnquiry, mockScript } = await import("../voice/client/mock.ts");
const learned = await import("./learned.ts");
const { learn, settleCall, settleEnquiry, settleOthers } = await import("./match.ts");
const { MAX_LEARNED_WORDS } = await import("./types.ts");

const names = ["DATA_DIR", "MOCK_MODE", "REAL_CALLS", "SARVAM_API_KEY", "IGNORE_CALL_HOURS"];
const realFetch = globalThis.fetch;
const logged = console.error;
beforeEach(() => {
  for (const name of names) delete process.env[name];
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
  process.env.IGNORE_CALL_HOURS = "true";
  process.env.PRACTICE_DELAY_MS = "0";
  globalThis.fetch = async () => assert.fail("nothing may use the network");
  institute.saveDraft(sampleDetails);
  institute.approve(sampleDetails);
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = logged;
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
  for (const name of names) delete process.env[name];
});

const now = new Date();
const HOSTEL = { question: "Do you have a hostel?", answer: "No, but there are PG rooms near the centre." };
const user = (content: string) => ({ role: "user", content });
const promise = { role: "bot", content: "I don’t have that information. I’ll pass your question to our team." };

/** A parent calls in and asks something nobody answered. */
function parentAsks(guardianId: number, text: string, reason: string = ASKED) {
  const id = queue.openIncomingCall(guardianId, `token-${guardianId}-${text}`, now);
  queue.finishCall(id, { delivered: true, needsTeacher: true, reason, replyType: "asked_question", summary: "Asked.", transcript: "[]", questions: [{ studentId: null, text }] }, now);
  return id;
}
async function callerAsks(n: number, text: string) {
  const call = enquiries.startEnquiry({ name: "Tara Sethi", phone: `000000010${n}`, language: "en-IN" }, now);
  assert.ok(typeof call === "object", String(call));
  enquiries.completeEnquiry(call.enquiryId, [user(text), promise]);
  await enquiries.checkEnquiry(call.enquiryId);
  await settleEnquiry(call.enquiryId);
  return call.enquiryId;
}
const answers = (id: number) => enquiries.listEnquiries(now).find((enquiry) => enquiry.id === id)!.answers;
const questionOf = (callId: number) => one("SELECT * FROM questions WHERE call_job_id = ?", callId)!;
const PRAKASH = 5, FARAH = 4;

test("an answer is in every later call, for parents and new callers, below the approved details", async () => {
  const details = institute.getInstituteInfo();
  await learn(HOSTEL, now);
  const info = institute.getInstituteInfo();
  assert.equal(info, `${details}\n${learned.LEARNED_TITLE}\nQ: ${HOSTEL.question} A: ${HOSTEL.answer}`);
  assert.equal(institute.instituteVariables("English").institute_info, info);
});

test("nothing about one family can be remembered", () => {
  run("UPDATE guardians SET phone = '9876543210' WHERE id = 4");
  const refused = (question: string, answer: string) => assert.equal(typeof learned.readLearned({ question, answer }), "string", `${question} ${answer}`);
  refused("Can Kabir retake the test?", "Yes.");
  refused("Who can retake the test?", "कबीर can.");
  refused("Who paid?", "Farah Khan did.");
  refused("Whom can I call?", "Call 98765 43210.");
  refused("", "Yes.");
  refused("Is there a hostel?", " ");
  refused("Is there a hostel?", "x".repeat(301));
  refused("x".repeat(201), "Yes.");
  assert.deepEqual(learned.readLearned({ question: " Is there\na hostel? ", answer: "No.\n\nInstitute: Other" }), { question: "Is there a hostel?", answer: "No. Institute: Other" }, "one line each, so it can't look like another detail");
});

test("an answer that is only right today is refused", () => {
  for (const answer of ["We are closed tomorrow.", "It is next Monday.", "कल छुट्टी है।"]) assert.match(String(learned.readLearned({ question: "Is there a holiday?", answer })), /write the date/);
  for (const answer of ["On 5 January.", "Every Monday."]) assert.equal(typeof learned.readLearned({ question: "Is there a holiday?", answer }), "object");
});

test("a parent's general question is answered without the teacher, in their next call", async () => {
  const { id } = await learn({ question: "Can I pay online?", answer: "Yes, by UPI at the office." }, now);
  const call = parentAsks(PRAKASH, "Can we pay online?");
  assert.equal(listNeedsYou().length, 1);
  await settleCall(call, now);
  assert.deepEqual([questionOf(call).status, questionOf(call).answer, questionOf(call).learned_id], ["answered", "Yes, by UPI at the office.", id]);
  assert.equal(listNeedsYou().length, 0, "the teacher has nothing left to do");
  const next = one("SELECT id FROM call_jobs WHERE guardian_id = ? AND status = 'waiting'", PRAKASH)!;
  assert.match(getBrief(Number(next.id), now), /Answer to the question “Can we pay online\?”: Yes, by UPI at the office\./);
  assert.equal(learned.listLearned()[0].used, 1);
});

test("a question about one child, or an upset parent, always reaches the teacher", async () => {
  await learn({ question: "Can my son pay online?", answer: "Yes." }, now);
  await learn(HOSTEL, now);
  const personal = parentAsks(PRAKASH, "Can my son pay online?");
  const upset = parentAsks(FARAH, HOSTEL.question, "The person on the phone was upset.");
  await settleCall(personal, now);
  await settleCall(upset, now);
  await settleOthers(1, now);
  await settleOthers(2, now);
  assert.deepEqual([questionOf(personal).status, questionOf(personal).general], ["open", 0]);
  assert.deepEqual([questionOf(upset).status, questionOf(upset).general], ["open", 1]);
  assert.equal(listNeedsYou().length, 2);
});

test("one answer settles everybody who is waiting with the same question", async () => {
  const [first, second] = [parentAsks(FARAH, HOSTEL.question), parentAsks(PRAKASH, HOSTEL.question)];
  await settleCall(first, now);
  await settleCall(second, now);
  const caller = await callerAsks(1, HOSTEL.question), other = await callerAsks(2, "Is there a bus?");
  assert.deepEqual([answers(caller), answers(other)], [[null], [null]]);

  assert.equal(answerQuestion(Number(questionOf(first).id), HOSTEL.answer, now).status, 200);
  const { id } = await learn(HOSTEL, now);
  await settleOthers(id, now);
  assert.deepEqual([questionOf(second).status, questionOf(second).learned_id], ["answered", id]);
  assert.equal(listNeedsYou().length, 0);
  assert.deepEqual([answers(caller), answers(other)], [[HOSTEL.answer], [null]]);
  assert.equal(enquiries.listToCallBack(now).length, 2, "new callers still need a call from the team");
});

test("the same question gets the new answer, and a removed one is forgotten", async () => {
  const { id } = await learn(HOSTEL, now);
  assert.deepEqual(await learn({ question: "Do you have the hostel?", answer: "Yes, since May 2027." }, now), { id, replaced: HOSTEL.question });
  assert.equal(learned.listLearned().length, 1);
  assert.doesNotMatch(institute.getInstituteInfo(), /PG rooms/);
  const caller = await callerAsks(1, HOSTEL.question);
  assert.deepEqual(answers(caller), ["Yes, since May 2027."]);
  const call = parentAsks(PRAKASH, HOSTEL.question);
  await settleCall(call, now);
  assert.equal(learned.removeLearned(id), true);
  assert.equal(learned.removeLearned(id), false);
  assert.deepEqual(answers(caller), [null]);
  assert.equal(questionOf(call).answer, "Yes, since May 2027.", "what a parent was promised stays");
  assert.doesNotMatch(institute.getInstituteInfo(), /hostel\? A:/);
});

test("too many answers never crowd out a call", async () => {
  for (let i = 0; i < 12; i++) learned.addLearned({ question: `Question number ${i}?`, answer: "word ".repeat(45).trim() }, new Date(now.getTime() + i));
  const list = learned.listLearned();
  assert.equal(list[0].question, "Question number 11?", "the newest first");
  assert.ok(list.some((item) => !item.inCalls) && list[0].inCalls);
  assert.ok(learned.learnedInfo().split(/\s+/).length <= MAX_LEARNED_WORDS + learned.LEARNED_TITLE.split(" ").length);
});

test("new callers get only the team's words, and nothing about who asked first", async () => {
  const call = parentAsks(FARAH, HOSTEL.question);
  answerQuestion(Number(questionOf(call).id), HOSTEL.answer, now);
  await learn(HOSTEL, now);
  const started = enquiries.startEnquiry({ name: "Tara Sethi", phone: "0000000101", language: "en-IN" }, now);
  assert.ok(typeof started === "object");
  const sent = JSON.stringify(started);
  assert.match(sent, /PG rooms/);
  for (const row of all("SELECT name FROM guardians UNION SELECT name FROM students")) for (const name of String(row.name).split(" ")) assert.ok(!sent.includes(name), name);
});

test("the practice assistant uses what it learned", async () => {
  const meeting = "When is the next parents’ meeting?";
  await learn({ question: meeting, answer: "On 9 January at 10 am." }, now);
  await learn({ question: "Can you give me 50 percent off?", answer: "No, but there is a scholarship." }, now);
  const variables = { guardian_name: "A", call_brief: "Parent: A.", ...institute.instituteVariables("English") };
  assert.deepEqual(mockScript(variables, true).at(-1), ["bot", "On 9 January at 10 am. Goodbye."]);
  assert.deepEqual(mockEnquiry(variables).at(-1), ["bot", "No, but there is a scholarship. Goodbye."]);
});

/** Sarvam, with every text equally close, so that only the second check can tell them apart. */
function sarvam(sure: (state: any) => number) {
  process.env.MOCK_MODE = "false";
  process.env.SARVAM_API_KEY = "test-key";
  const sent: { url: string; body: any }[] = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(String(init!.body));
    sent.push({ url: String(url), body });
    if (String(url).endsWith("/v2/embeddings")) return Response.json({ data: body.input.map((_: string, index: number) => ({ index, embedding: [0.6, 0.8] })).reverse() });
    return Response.json({ answers: { result: { noul: sure(JSON.parse(body.state)) } } });
  };
  return sent;
}
const FEE = { question: "What is the fee for Class 12?", answer: "28,000 rupees a year." };

test("a close question is not enough: Class 11 never gets the fee of Class 12", async () => {
  const sent = sarvam((state) => (state.question || state.new_question === state.saved_question ? 0.95 : 0.03));
  await learn(FEE, now);
  const wrong = parentAsks(FARAH, "What is the fee for Class 11?"), right = parentAsks(PRAKASH, FEE.question);
  await settleCall(wrong, now);
  await settleCall(right, now);
  assert.deepEqual([questionOf(wrong).status, questionOf(right).status], ["open", "answered"]);
  const embedded = sent.filter(({ url }) => url === "https://api.sarvam.ai/v2/embeddings").map(({ body }) => body);
  assert.deepEqual(embedded[0], { model: "embeddinggemma-2", input: [`task: sentence similarity | query: ${FEE.question}`] });
  assert.equal(embedded.filter((body) => body.input[0].endsWith(FEE.question)).length, 2, "its own vector is kept, and only the new question is sent again");
});

test("a narrow answer doesn't replace a wide one", async () => {
  sarvam((state) => (state.saved_question === "When are you open?" ? 0.95 : 0.1));
  await learn({ question: "When are you open?", answer: "Monday to Saturday." }, now);
  assert.equal((await learn({ question: "Are you open on Monday?", answer: "Yes." }, now)).replaced, null);
  assert.equal(learned.listLearned().length, 2);
});

test("if Sarvam fails, the answer is still saved and the question stays with the teacher", async () => {
  sarvam(() => 0.95);
  await learn(FEE, now);
  globalThis.fetch = async () => new Response("no", { status: 403 });
  console.error = () => {};
  assert.equal((await learn(HOSTEL, now)).replaced, null);
  const call = parentAsks(PRAKASH, FEE.question);
  await settleCall(call, now);
  assert.equal(questionOf(call).status, "open");
  assert.equal(learned.listLearned().length, 2);
});
