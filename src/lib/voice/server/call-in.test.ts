import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { mockScript } from "../client/mock.ts";

process.env.PRACTICE_DELAY_MS = "0";
const { all, one } = await import("../../db.ts");
const queue = await import("../../calls/queue.ts");
const messages = await import("../../messages/messages.ts");
const { listNeedsYou } = await import("../../home/home.ts");
const { getReport } = await import("../../report/report.ts");
const { getTimeline } = await import("../../students/timeline.ts");
const institute = await import("../../institute/institute.ts");
const { sampleDetails } = await import("../../institute/types.ts");
const { countWords, MAX_WORDS } = await import("../../calls/brief.ts");
const { answerCall, callIn, sessionCall } = await import("./session.ts");
const { completeCall } = await import("./results.ts");
const { signedAddress } = await import("./signed-address.ts");

const settings = { SARVAM_ORG_ID: "org", SARVAM_WORKSPACE_ID: "space", SARVAM_OUTBOUND_APP_ID: "out", SARVAM_INBOUND_APP_ID: "in", SARVAM_VOICE_API_KEY: "voice-key" };
const names = ["MOCK_MODE", "MAX_INCOMING_PER_DAY", ...Object.keys(settings)];
const realFetch = globalThis.fetch;
beforeEach(() => {
  for (const name of names) delete process.env[name];
  process.env.IGNORE_CALL_HOURS = "true";
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const name of [...names, "IGNORE_CALL_HOURS"]) delete process.env[name];
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const MEERA = 2, FARAH = 4, KABIR = 4, DEV = 2, SARA = 8, PRAKASH = 5, NEHA = 5;
const send = (studentIds: number[], text = "Sports day is on Friday.") => messages.approveMessage(messages.createMessage({ text, type: "general", dueAt: null, studentIds }).id);
function open(guardianId: number, now = new Date()) {
  const call = callIn(guardianId, now);
  assert.ok(typeof call === "object", String(call));
  return call;
}
const spoken = (call: ReturnType<typeof open>) => mockScript(call.agent.variables, true).map(([role, content]) => ({ role, content }));
const statusOf = (id: number) => one("SELECT status FROM call_jobs WHERE id = ?", id)!.status;

test("the ids are what the tests think they are", () => {
  assert.deepEqual(all("SELECT id, name FROM guardians WHERE id IN (2, 4, 5) ORDER BY id").map((g) => g.name), ["Meera Nair", "Farah Khan", "Prakash Joshi"]);
});

test("Kabir's parent calls first: they hear everything and leave the call list", async () => {
  send([KABIR]);
  const [waiting] = queue.listQueue();
  const call = open(FARAH);
  assert.equal(call.direction, "incoming");
  assert.match(call.agent.variables.call_brief, /Sports day/);
  assert.doesNotMatch(call.agent.variables.call_brief, /Dev|Sara|Aman/);
  assert.equal(sessionCall(call.sessionToken), call.callJobId);
  await completeCall(call.callJobId, spoken(call));
  assert.equal(statusOf(call.callJobId), "done");
  assert.equal(statusOf(waiting.id), "cancelled");
  assert.equal(queue.listQueue().length, 0);
  const report = getReport();
  assert.deepEqual([report.reached, report.waiting, report.replies[0].incoming, report.replies[0].readOn], [1, 0, true, KABIR]);
});

test("both kinds of call get the approved institute details, never the draft", () => {
  send([KABIR, DEV]);
  const before = open(FARAH).agent.variables;
  assert.deepEqual([before.institute_name, before.institute_info], ["your institute", institute.NOTHING_APPROVED]);

  institute.saveDraft(sampleDetails);
  assert.equal(open(FARAH).agent.variables.institute_info, institute.NOTHING_APPROVED);
  institute.approve(sampleDetails);
  institute.saveDraft({ ...sampleDetails, name: "Draft Centre", fees: "Class 11: 99,000 rupees." });

  const incoming = open(FARAH).agent.variables;
  const [ringing] = queue.startCalls().started.filter((id) => one("SELECT guardian_id FROM call_jobs WHERE id = ?", id)!.guardian_id === MEERA);
  const outgoing = answerCall(ringing, MEERA);
  assert.ok(typeof outgoing === "object");
  for (const variables of [incoming, outgoing.agent.variables]) {
    assert.equal(variables.institute_name, "Demo Coaching Centre");
    assert.equal(variables.institute_info, institute.getInstituteInfo());
    assert.match(variables.institute_info, /24,000/);
    assert.doesNotMatch(JSON.stringify(variables), /99,000|Draft Centre/);
  }
});

test("institute details leave the brief alone: only their own child, under 150 words", () => {
  send([KABIR, DEV]);
  const before = open(FARAH).agent.variables.call_brief;
  institute.saveDraft(sampleDetails);
  institute.approve(sampleDetails);
  const { call_brief } = open(FARAH).agent.variables;
  assert.equal(call_brief, before);
  assert.match(call_brief, /Kabir/);
  assert.doesNotMatch(call_brief, /Dev|Sara|Aman|24,000/);
  assert.ok(countWords(call_brief.split("\n\n")[0]) < MAX_WORDS);
});

test("a fee question answered from the details is not left for the teacher, but whether they paid is", async () => {
  institute.saveDraft(sampleDetails);
  institute.approve(sampleDetails);
  const texts = () => all("SELECT text FROM questions ORDER BY id").map((q) => q.text);
  const call = open(FARAH);
  const lines = spoken(call);
  assert.ok(lines.some(({ role, content }) => role === "bot" && content === sampleDetails.fees), "the exact approved fees");
  await completeCall(call.callJobId, lines);
  assert.deepEqual(texts(), []);
  assert.equal(getReport().replies[0].replyType, "agreed", "an answered question doesn't hide what the parent agreed to");

  const second = open(FARAH);
  await completeCall(second.callJobId, [
    { role: "user", content: "What is the Class 11 fee?" }, { role: "bot", content: "24,000 rupees a year." },
    { role: "user", content: "Did my fee payment arrive?" }, { role: "bot", content: "I don't have that information. I'll pass your question to the teacher." },
  ]);
  assert.deepEqual(texts(), ["Did my fee payment arrive?"]);
});

test("hanging up straight away keeps the message in the call list", async () => {
  send([KABIR]);
  const call = open(FARAH);
  await completeCall(call.callJobId, []);
  assert.equal(statusOf(call.callJobId), "cancelled");
  assert.deepEqual(queue.listQueue().map((c) => c.status), ["waiting"]);
  assert.equal(getReport().reached, 0);
});

test("an upset parent who hangs up before the message still has it waiting, and was not unreachable", async () => {
  send([KABIR]);
  const call = open(FARAH);
  await completeCall(call.callJobId, [{ role: "user", content: "This is so unfair." }, { role: "bot", content: "I am sorry." }]);
  assert.equal(statusOf(call.callJobId), "needs_teacher");
  const { reached, notReached, waiting, needsYou } = getReport();
  assert.deepEqual([reached, notReached, waiting, needsYou.length], [0, 0, 1, 1]);
});

test("with nothing waiting, a question still reaches the teacher and each child's page", async () => {
  const call = open(PRAKASH);
  assert.match(call.agent.variables.call_brief, /^Parent: Prakash Joshi\.\nNo feedback to share about Neha Joshi:.*\n\nTest record/);
  assert.match(call.agent.greeting, /^नमस्ते Prakash Joshi,/);
  assert.doesNotMatch(JSON.stringify(spoken(call)), /No feedback to share/, "a note to the assistant is not read out");
  await completeCall(call.callJobId, spoken(call));
  const [need] = listNeedsYou();
  assert.deepEqual([need.guardianName, need.questions.map((q) => q.text), need.readOn], ["Prakash Joshi", ["When is the next parents’ meeting?"], NEHA]);
  const { reached, notReached, replies } = getReport();
  assert.deepEqual([reached, notReached, replies.map((r) => r.students)], [1, 0, [["Neha Joshi"]]]);
  assert.equal(getTimeline(NEHA)!.timeline.filter((e) => e.kind === "call").length, 1);
  assert.equal(getTimeline(KABIR)!.timeline.some((e) => e.kind === "call"), false, "not on anybody else's page");
});

test("a call about nothing in particular is on both children's pages", async () => {
  const call = open(MEERA);
  await completeCall(call.callJobId, [{ role: "user", content: "Hello, all good." }, { role: "bot", content: "Goodbye." }]);
  for (const id of [DEV, SARA]) assert.equal(getTimeline(id)!.timeline.filter((e) => e.kind === "call" && e.delivered).length, 1);
});

test("calling in while the phone is ringing replaces that call, and costs no try", async () => {
  send([KABIR]);
  const [id] = queue.startCalls().started;
  const call = open(FARAH);
  assert.equal(queue.ringingCall(FARAH), null);
  assert.deepEqual({ ...one("SELECT status, attempts FROM call_jobs WHERE id = ?", id) }, { status: "waiting", attempts: 0 });
  assert.match(call.agent.variables.call_brief, /Sports day/);
  assert.deepEqual(queue.startCalls().started, [], "nobody is rung while they are talking");
  await completeCall(call.callJobId, spoken(call));
  assert.equal(statusOf(id), "cancelled");
});

test("nobody can call in while already talking on our call", () => {
  send([KABIR]);
  const [id] = queue.startCalls().started;
  assert.equal(typeof answerCall(id, FARAH), "object");
  assert.equal(callIn(FARAH), "talking");
});

test("calling again ends the earlier call and its token", () => {
  const first = open(FARAH), second = open(FARAH);
  assert.equal(sessionCall(first.sessionToken), null);
  assert.equal(sessionCall(second.sessionToken), second.callJobId);
});

test("a fifth caller is told the lines are busy", () => {
  for (const id of [1, 2, 3, 4]) open(id);
  assert.equal(callIn(5), "busy");
  open(4);
});

test("a real call uses the agent for incoming calls, and only so many a day", async () => {
  process.env.MOCK_MODE = "false";
  assert.equal(callIn(FARAH), "unready");
  assert.equal(all("SELECT id FROM call_jobs WHERE direction = 'incoming'").length, 0);
  Object.assign(process.env, settings, { MAX_INCOMING_PER_DAY: "2" });
  const asked: string[] = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    return Response.json({ url: "wss://x", reference_id: "r" });
  };
  const call = open(FARAH);
  assert.deepEqual([call.engine, call.agent.appId], ["voice_agents", "in"]);
  const query = new URLSearchParams("interaction_type=call");
  assert.equal((await signedAddress(call.sessionToken, "orgs/org/workspaces/space/apps/out/url", query)).status, 404);
  assert.equal((await signedAddress(call.sessionToken, "orgs/org/workspaces/space/apps/in/url", query)).status, 200);
  assert.deepEqual(asked, ["https://apps.sarvam.ai/api/app-runtime/orgs/org/workspaces/space/apps/in/url?interaction_type=call"]);
  open(FARAH);
  assert.equal(callIn(FARAH), "too_many");
  open(FARAH, new Date(Date.now() + 25 * 3_600_000));
});
