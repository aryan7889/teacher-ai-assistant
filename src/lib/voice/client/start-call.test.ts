import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { mockScript } from "./mock.ts";
import { startCall } from "./start-call.ts";
import type { AgentSettings } from "./types.ts";

const variables = {
  guardian_name: "Farah Khan",
  call_brief: "Parent: Farah Khan.\nKabir Khan, feedback from 26 December: Forgot the test again. Needs to revise chapter 4.\nSchool message for Kabir Khan: The fee is due on 30 December.",
  institute_name: "Demo Coaching Centre",
  institute_info: "Institute: Demo Coaching Centre.\nFees: Class 11 Science: 24,000 rupees a year.\nNever say: Do not promise a rank.",
};
const agent: AgentSettings = { orgId: "", workspaceId: "", appId: "", language: "English", greeting: "Hello.", variables };

function call(options: { maxSeconds?: number } = {}) {
  const log: string[] = [];
  const { stop } = startCall({
    callJobId: 1, sessionToken: "test", engine: "mock", maxSeconds: 120, agent, ...options,
    onTranscript: (role, content) => log.push(`${role}: ${content}`),
    onState: (state) => log.push(`[${state}]`),
    onEnd: (reason) => log.push(`<${reason}>`),
  });
  return { log, stop };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());
/** In small steps, because each line of the script sets the timer for the next. */
const pass = (seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) mock.timers.tick(100);
};

test("the scripted call plays to the end", () => {
  const { log } = call();
  assert.deepEqual(log, ["[connecting]"]);
  pass(100);
  assert.deepEqual(log, [
    "[connecting]", "[connected]",
    ...mockScript(variables).map(([role, content]) => `${role}: ${content}`),
    "[ended]", "<agent>",
  ]);
});

test("nothing about the child is said before the parent confirms", () => {
  const script = mockScript(variables);
  assert.equal(script[0][0], "user");
  assert.match(script[0][1], /^Yes, this is Farah Khan/);
});

test("every point of the brief is said word for word", () => {
  const said = mockScript(variables).filter(([role]) => role === "bot").map(([, content]) => content);
  for (const point of variables.call_brief.split("\n").slice(1)) assert.ok(said.includes(point), point);
  assert.ok(!said.some((line) => line.startsWith("Parent:")));
});

test("with nothing in the brief, nothing is made up", () => {
  const script = mockScript({ ...variables, call_brief: "Parent: Farah Khan." });
  assert.deepEqual(script.map(([role]) => role), ["user", "bot"]);
  assert.match(script[1][1], /teacher will call you back/);
});

test("a parent who calls in asks about fees, and hears the approved words", () => {
  for (const call_brief of [variables.call_brief, "Parent: Farah Khan."]) {
    const script = mockScript({ ...variables, call_brief }, true);
    const at = script.findIndex(([, content]) => content === "What are the fees?");
    assert.deepEqual(script[at + 1], ["bot", "Class 11 Science: 24,000 rupees a year."]);
    assert.ok(!script.some(([, content]) => content.includes("rank")), "the limits are not read out");
  }
  const unknown = mockScript({ ...variables, institute_info: "No institute details have been approved." }, true);
  assert.ok(![...unknown, ...mockScript(variables)].some(([, content]) => content === "What are the fees?"));
});

test("stop() ends the call at once, and only once", () => {
  const { log, stop } = call();
  pass(5);
  const before = [...log];
  assert.ok(before.some((line) => line.startsWith("user:")), "the call was under way");
  stop();
  stop();
  pass(100);
  assert.deepEqual(log, [...before, "[ended]", "<stopped>"]);
});

test("stop() works before the call has connected", () => {
  const { log, stop } = call();
  stop();
  pass(100);
  assert.deepEqual(log, ["[connecting]", "[ended]", "<stopped>"]);
});

test("stop() after the call has ended changes nothing", () => {
  const { log, stop } = call();
  pass(100);
  const before = [...log];
  stop();
  assert.deepEqual(log, before);
});

test("a call that runs too long is hung up", () => {
  const { log } = call({ maxSeconds: 6 });
  pass(100);
  assert.deepEqual(log.slice(-2), ["[ended]", "<time_limit>"]);
  assert.ok(!log.some((line) => line.includes("Goodbye")));
});


test("a call that never began isn't called cut off", () => {
  const logged = mock.method(console, "error", () => {});
  const { log } = call({ engine: "missing" } as object);
  logged.mock.restore();
  assert.deepEqual(log, ["[connecting]", "[ended]", "<unavailable>"]);
});
