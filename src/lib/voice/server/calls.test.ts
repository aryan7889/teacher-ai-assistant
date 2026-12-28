import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { mockScript } from "../client/mock.ts";

process.env.PRACTICE_DELAY_MS = "0";
const { all, one, run } = await import("../../db.ts");
const store = await import("../../notes/store.ts");
const queue = await import("../../calls/queue.ts");
const { resetPin } = await import("../../calls/parents.ts");
const { checkPin, pairedParent, pairPhone } = await import("./phone.ts");
const { answerCall, sessionCall } = await import("./session.ts");
const { callAfter, completeCall, decide } = await import("./results.ts");
const { signedAddress } = await import("./signed-address.ts");
type Reading = import("./results.ts").CallReading;

const settings = { SARVAM_ORG_ID: "org", SARVAM_WORKSPACE_ID: "space", SARVAM_OUTBOUND_APP_ID: "app", SARVAM_VOICE_API_KEY: "voice-key" };
const realFetch = globalThis.fetch;
beforeEach(() => {
  for (const name of ["MOCK_MODE", "REAL_CALLS", ...Object.keys(settings)]) delete process.env[name];
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete (process.env as Record<string, string | undefined>).NODE_ENV;
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const now = new Date();
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const FARAH = { phone: "0000000004", pin: "1104" }, MEERA = { phone: "0000000002", pin: "1102" };
const idOf = ({ phone }: { phone: string }) => Number(one("SELECT id FROM guardians WHERE phone = ?", phone)!.id);

/** Kabir's older approved note, on its way to his parent. */
function ring() {
  queue.queueNotes(store.listApproved().filter((n) => n.studentId === 4).map((n) => n.id));
  return queue.startCalls().started[0];
}
function answer() {
  const id = ring();
  const call = answerCall(id, idOf(FARAH));
  assert.ok(typeof call === "object");
  return { id, call };
}
const user = (content: string) => ({ role: "user", content });
const bot = (content: string) => ({ role: "bot", content });
const jobOf = (id: number) => one("SELECT * FROM call_jobs WHERE id = ?", id)!;
const resultOf = (id: number) => one("SELECT * FROM call_results WHERE call_job_id = ?", id)!;

// ---------- Pairing ----------

test("a phone is paired with the right number and PIN only", () => {
  const { phoneToken, guardianName } = pairPhone(FARAH.phone, FARAH.pin)!;
  assert.equal(guardianName, "Farah Khan");
  assert.equal(pairedParent(phoneToken), idOf(FARAH));
  assert.equal(pairPhone(FARAH.phone, MEERA.pin), null);
  assert.equal(pairPhone("0000000099", FARAH.pin), null);
});

test("a phone token can't be changed, outlive 30 days or survive a new PIN", () => {
  const { phoneToken } = pairPhone(FARAH.phone, FARAH.pin, now)!;
  const [id, until, signature] = phoneToken.split(".");
  assert.equal(pairedParent(`${idOf(MEERA)}.${until}.${signature}`), null, "another parent");
  assert.equal(pairedParent(`${id}.${Number(until) + 1}.${signature}`), null, "a later end date");
  for (const bad of ["", "x", `${id}.${until}`, `${id}.${until}.${"A".repeat(43)}`]) assert.equal(pairedParent(bad), null);
  assert.equal(pairedParent(phoneToken, later(29 * 1440)), idOf(FARAH));
  assert.equal(pairedParent(phoneToken, later(31 * 1440)), null);
  resetPin(4);
  assert.equal(pairedParent(phoneToken), null);
});

test("five wrong PINs lock the number for 15 minutes", () => {
  for (let i = 0; i < 5; i++) assert.equal(checkPin(FARAH.phone, "0000", now), null);
  assert.equal(checkPin(FARAH.phone, FARAH.pin, later(14)), null, "even the right PIN waits");
  assert.ok(checkPin(MEERA.phone, MEERA.pin, now), "other parents are not locked");
  assert.ok(checkPin(FARAH.phone, FARAH.pin, later(16)));
});

test("a right PIN starts the count again", () => {
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 4; i++) checkPin(FARAH.phone, "0000", now);
    assert.ok(checkPin(FARAH.phone, FARAH.pin, now));
  }
});

// ---------- Answering ----------

test("answering gives the brief once, to the right parent", () => {
  const id = ring();
  assert.equal(answerCall(id, idOf(MEERA)), "missing", "another parent's call");
  assert.equal(answerCall(999, idOf(FARAH)), "missing");
  const call = answerCall(id, idOf(FARAH));
  assert.ok(typeof call === "object");
  assert.equal(call.engine, "mock");
  assert.equal(call.agent.language, "English");
  assert.equal(call.agent.variables.guardian_name, "Farah Khan");
  assert.match(call.agent.variables.call_brief, /chapter 3/);
  assert.equal(answerCall(id, idOf(FARAH)), "over", "a second phone is too late");
});

test("the session token works for its own call, and is not stored", () => {
  const { id, call } = answer();
  assert.equal(sessionCall(call.sessionToken), id);
  assert.equal(sessionCall("other"), null);
  assert.equal(sessionCall(""), null);
  assert.ok(!JSON.stringify(jobOf(id)).includes(call.sessionToken));
});

test("a real call that isn't set up keeps ringing", () => {
  const id = ring();
  process.env.MOCK_MODE = "false";
  assert.equal(answerCall(id, idOf(FARAH)), "unready");
  assert.equal(queue.ringingCall(idOf(FARAH)), id);
});

// ---------- Real calls ----------

const PATH = "orgs/org/workspaces/space/apps/app/url";
const CALL = new URLSearchParams("interaction_type=call");
/** An answered real call, and every request that would have gone to Sarvam. */
function realCall(reply = () => Response.json({ url: "wss://sarvam.test/?signed=1", reference_id: "r", other: "x" })) {
  Object.assign(process.env, settings, { REAL_CALLS: "true" });
  const sent: { url: string; headers: Headers }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: new Headers(init.headers) });
    return reply();
  }) as unknown as typeof fetch;
  const { call } = answer();
  return { call, sent };
}

test("a real call gets its address, with the key added on the server", async () => {
  const { call, sent } = realCall();
  assert.equal(call.engine, "voice_agents");
  assert.deepEqual([call.agent.orgId, call.agent.workspaceId, call.agent.appId], ["org", "space", "app"]);
  const response = await signedAddress(call.sessionToken, PATH, new URLSearchParams("interaction_type=call&version=9"));
  assert.deepEqual(await response.json(), { url: "wss://sarvam.test/?signed=1", reference_id: "r" });
  assert.equal(sent[0].url, `https://apps.sarvam.ai/api/app-runtime/${PATH}?interaction_type=call`);
  assert.equal(sent[0].headers.get("x-api-key"), "voice-key");
  assert.ok(!JSON.stringify(call).includes("voice-key"));
});

test("no valid token, no call: nothing reaches Sarvam", async () => {
  const { call, sent } = realCall();
  const { phoneToken } = pairPhone(FARAH.phone, FARAH.pin)!;
  for (const token of ["", "guess", phoneToken]) assert.equal((await signedAddress(token, PATH, CALL)).status, 401);
  for (const path of ["orgs/org/workspaces/space/apps/other/url", `${PATH}/..`, "orgs", ""]) assert.equal((await signedAddress(call.sessionToken, path, CALL)).status, 404, path);
  assert.equal((await signedAddress(call.sessionToken, PATH, new URLSearchParams("interaction_type=chat"))).status, 404);
  await completeCall(sessionCall(call.sessionToken)!, []);
  assert.equal((await signedAddress(call.sessionToken, PATH, CALL)).status, 401, "after the call has ended");
  assert.equal(sent.length, 0);
});

test("one call can't be connected again and again", async () => {
  const { call, sent } = realCall();
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await signedAddress(call.sessionToken, PATH, CALL)).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  assert.equal(sent.length, 3);
});

test("a refusal from Sarvam keeps its status but not its text", async () => {
  const quiet = console.error;
  console.error = () => {};
  const { call } = realCall(() => new Response("key voice-key is wrong", { status: 403 }));
  const response = await signedAddress(call.sessionToken, PATH, CALL);
  console.error = quiet;
  assert.equal(response.status, 403);
  assert.ok(!(await response.text()).includes("voice-key"));
});

test("practice mode only makes real calls when asked, and never when online", () => {
  Object.assign(process.env, settings);
  const engine = () => {
    const call = answer().call;
    run("UPDATE call_jobs SET status = 'waiting', attempts = 0");
    return call.engine;
  };
  assert.equal(engine(), "mock");
  process.env.REAL_CALLS = "true";
  assert.equal(engine(), "voice_agents");
  Object.assign(process.env, { NODE_ENV: "production" });
  assert.equal(engine(), "mock");
});

// ---------- Results ----------

test("the practice call is delivered and saved", async () => {
  const { id, call } = answer();
  await completeCall(id, mockScript(call.agent.variables).map(([role, content]) => ({ role, content })));
  assert.equal(jobOf(id).status, "done");
  assert.equal(resultOf(id).reply_type, "agreed");
  assert.equal(one("SELECT delivered FROM call_items WHERE call_job_id = ?", id)!.delivered, 1);
  assert.equal(sessionCall(call.sessionToken), null, "the token ends with the call");
});

test("sending a call twice saves it once", async () => {
  const { id } = answer();
  const lines = [user("Yes, speaking."), bot("Kabir missed the test."), bot("Can you help?"), user("Yes, we will.")];
  await Promise.all([completeCall(id, lines), completeCall(id, lines)]);
  await completeCall(id, lines);
  assert.equal(all("SELECT id FROM call_results WHERE call_job_id = ?", id).length, 1);
});

test("a wrong person: nothing is delivered, and the parent is called again", async () => {
  const { id } = answer();
  await completeCall(id, [user("No, wrong number."), bot("Sorry. Goodbye.")]);
  assert.equal(jobOf(id).status, "waiting");
  assert.equal(one("SELECT delivered FROM call_items WHERE call_job_id = ?", id)!.delivered, 0);
});

test("a call nobody spoke in is not delivered", async () => {
  for (const lines of [[], [bot("Hello?")]]) {
    const { id } = answer();
    await completeCall(id, lines);
    assert.equal(jobOf(id).status, "waiting");
  }
});

test("already paid: the teacher is told", async () => {
  const { id } = answer();
  await completeCall(id, [user("Yes, speaking."), bot("The fee is pending."), bot("When can you pay?"), user("I already paid it.")]);
  assert.equal(jobOf(id).status, "needs_teacher");
  assert.match(String(resultOf(id).reason), /already done/);
});

test("an unknown question is saved for the teacher", async () => {
  const { id } = answer();
  await completeCall(id, [user("Yes, speaking."), bot("Kabir missed the test."), user("When is the next one?"), bot("I'll pass your question to the teacher.")]);
  assert.equal(jobOf(id).status, "needs_teacher");
  assert.deepEqual(all("SELECT text, student_id FROM questions").map((q) => ({ ...q })), [{ text: "When is the next one?", student_id: 4 }]);
});

test("if Sarvam can't read the call, the teacher gets it with the words", async () => {
  const { id } = answer();
  process.env.MOCK_MODE = "false";
  delete process.env.SARVAM_API_KEY;
  const quiet = console.error;
  console.error = () => {};
  await completeCall(id, [user("Yes, speaking.")]).finally(() => (console.error = quiet));
  assert.equal(jobOf(id).status, "needs_teacher");
  assert.match(String(resultOf(id).transcript), /Yes, speaking/);
  assert.equal(one("SELECT delivered FROM call_items WHERE call_job_id = ?", id)!.delivered, 0);
});

// ---------- Rules ----------

const good: Reading = { rightPerson: 0.9, delivered: 0.9, needsTeacher: 0.1, safety: 0.01, reply: "agreed", summary: "Will help.", questions: [], callBack: null };
const children = [{ id: 2, name: "Dev Nair" }, { id: 8, name: "Sara Nair" }];
const judge = (over: Partial<Reading>, lines = [user("Yes.")]) => decide({ ...good, ...over }, lines, children);

test("both limits must be reached before anything counts as delivered", () => {
  assert.equal(judge({ rightPerson: 0.7, delivered: 0.7 }).delivered, true);
  assert.equal(judge({ rightPerson: 0.69 }).delivered, false);
  assert.equal(judge({ delivered: 0.69 }).delivered, false);
});

test("the teacher is needed for harm, an upset parent, something already done, or a question", () => {
  assert.equal(judge({}).needsTeacher, false);
  for (const over of [{ safety: 0.5 }, { reply: "upset" }, { reply: "already_done" }, { questions: ["When is the test?"] }, { needsTeacher: 0.6 }] as Partial<Reading>[]) {
    assert.equal(judge(over).needsTeacher, true, JSON.stringify(over));
  }
  assert.match(judge({ safety: 0.5, reply: "upset" }).reason!, /harm/, "harm comes first");
});

test("with the wrong person, harm still reaches the teacher but questions don't", () => {
  const wrong = { rightPerson: 0.1, delivered: 0.1, needsTeacher: 0.9, questions: ["Who is this?"] };
  assert.deepEqual([judge(wrong).needsTeacher, judge(wrong).questions], [false, []]);
  assert.equal(judge({ ...wrong, safety: 0.9 }).needsTeacher, true);
});

test("a question the model forgot is kept in the parent's own words", () => {
  const lines = [user("Yes."), bot("Sara needs practice in fractions."), user("Which book should Sara use?"), bot("I don't have that information. I'll pass your question to the teacher.")];
  assert.deepEqual(judge({}, lines).questions, [{ studentId: 8, text: "Which book should Sara use?" }]);
});

test("the assistant's own questions and plain statements are not the parent's questions", () => {
  const lines = [user("Yes."), bot("The fee is pending. When do you expect to pay?"), user("I paid it.")];
  assert.deepEqual(judge({ questions: ["When do you expect to pay?", "I paid it."] }, lines).questions, []);
});

test("a parent who hangs up early is called again, not passed to the teacher", () => {
  const early = judge({ delivered: 0.1, needsTeacher: 0.6 });
  assert.deepEqual([early.delivered, early.needsTeacher], [false, false]);
});

test("a question is only tied to a child when it is clear which one", () => {
  const about = (text: string) => judge({ questions: [text] }).questions[0].studentId;
  assert.equal(about("When is Dev's test?"), 2);
  assert.equal(about("When is the test?"), null);
  assert.equal(about("Can Dev and Sara come?"), null);
});

test("a call-back time is used only when it is still to come, by day, and the message was not heard", () => {
  const noon = new Date("2026-12-28T12:00:00+05:30");
  const at = (text: string | null, from = noon) => callAfter(text, from);
  assert.equal(at("today 18:00"), "2026-12-28T12:30:00.000Z");
  assert.equal(at("Tomorrow 09:30"), "2026-12-29T04:00:00.000Z");
  assert.equal(at("today 18:00", new Date("2026-12-28T00:30:00+05:30")), "2026-12-28T12:30:00.000Z", "just after midnight in India is already today");
  for (const text of [null, "-", "today 11:00", "today 23:00", "tomorrow 03:00", "today 25:00", "at six", "tomorrow 18:00 | ring all"]) assert.equal(at(text), null, String(text));
  const asked = (over: Partial<Reading>) => decide({ ...good, callBack: "today 18:00", ...over }, [user("Call at six.")], children, noon).callAfter;
  assert.equal(asked({ rightPerson: 0.1 }), "2026-12-28T12:30:00.000Z", "somebody else answered");
  assert.equal(asked({}), null, "they have heard everything");
});

test("a real reading keeps the call-back time, and counts the greeting once", async () => {
  const { id } = answer();
  Object.assign(process.env, { MOCK_MODE: "false", SARVAM_API_KEY: "key" });
  const sent: string[] = [];
  let report = "Summary: Somebody else answered.\nQuestions: -\nCall back: tomorrow 18:00";
  globalThis.fetch = async (url, init) => {
    sent.push(String(init?.body));
    if (String(url).endsWith("/v2/systemone")) return Response.json({ answers: { right_person: { noul: 0.1 }, delivered: { noul: 0.1 }, needs_teacher: { noul: 0.1 }, safety: { noul: 0.01 }, reply: { choice: "unclear" } } });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: report } }] });
  };
  await completeCall(id, [bot("Hello, am I speaking with Farah Khan?"), user("No, call tomorrow at six.")]).finally(() => delete process.env.SARVAM_API_KEY);
  assert.equal(jobOf(id).status, "waiting");
  assert.equal(jobOf(id).call_after, callAfter("tomorrow 18:00"));
  assert.ok(sent.length && sent.every((body) => body.split("speaking with").length === 2), "one greeting");
});
