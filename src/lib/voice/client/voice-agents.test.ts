/** The real engine against a stand-in for the package. No microphone, no network, no credits. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EngineEvents } from "./types.ts";
import { createVoiceEngine, type Conversation, type ConversationInput } from "./voice-agents.ts";

const settled = () => new Promise((resolve) => setImmediate(resolve));
const agent = { orgId: "o", workspaceId: "w", appId: "a", language: "English" as const, greeting: "Hello, am I speaking with Farah Khan?", variables: { guardian_name: "Farah Khan", call_brief: "Kabir", institute_name: "Demo", institute_info: "Institute: Demo." } };

function setup(over: Partial<Conversation> = {}, microphone = async () => {}) {
  const log: string[] = [];
  let input!: ConversationInput;
  let drop!: () => void;
  const dropped = new Promise<void>((resolve) => (drop = resolve));
  const events: EngineEvents = {
    connected: () => log.push("connected"),
    said: (role, content) => log.push(`${role}: ${content}`),
    ended: (reason) => log.push(`<${reason}>`),
  };
  const hangUp = createVoiceEngine(microphone, async (given) => {
    input = given;
    log.push("open");
    return {
      start: async () => void log.push("start"),
      stop: async () => void log.push("stop"),
      waitForConnect: async () => true,
      waitForDisconnect: () => dropped,
      ...over,
    };
  })({ callJobId: 1, sessionToken: "t", agent }, events);
  return { log, hangUp, drop, input: () => input };
}

test("a call connects, passes on what is said, and hangs up", async () => {
  const { log, hangUp, input } = setup();
  await settled();
  input().said("bot", " Kabir missed the test. ");
  input().said("user", "Okay.");
  input().said("bot", "  ");
  hangUp();
  assert.deepEqual(log, ["open", "start", "connected", "bot: Hello, am I speaking with Farah Khan?", "bot: Kabir missed the test.", "user: Okay.", "stop"]);
});

test("the agent's goodbye is not mistaken for a lost connection", async () => {
  const { log, drop, input } = setup();
  await settled();
  input().agentEnded();
  drop();
  await settled();
  assert.deepEqual(log.slice(4), ["<agent>", "<failed>"], "startCall keeps only the first");
});

test("a lost connection ends the call", async () => {
  const { log, drop } = setup();
  await settled();
  drop();
  await settled();
  assert.equal(log.at(-1), "<failed>");
});

test("without a microphone nothing is opened, so nothing is paid", async () => {
  const { log } = setup({}, async () => { throw new Error("denied"); });
  await settled();
  assert.deepEqual(log, ["<no_microphone>"]);
});

test("hanging up while the browser asks for the microphone opens nothing", async () => {
  let allow!: () => void;
  const { log, hangUp } = setup({}, () => new Promise((resolve) => (allow = resolve)));
  hangUp();
  allow();
  await settled();
  assert.deepEqual(log, []);
});

test("hanging up while the call is starting stops it again afterwards", async () => {
  let started!: () => void;
  const { log, hangUp } = setup({ start: () => new Promise((resolve) => (started = resolve)) });
  await settled();
  hangUp();
  log.length = 0;
  started();
  await settled();
  assert.deepEqual(log, ["stop"], "or the paid call would go on without anybody");
});

test("a call that can't start or connect fails", async () => {
  const quiet = console.error;
  console.error = () => {};
  const refused = setup({ start: async () => { throw new Error("401"); } });
  const silent = setup({ waitForConnect: async () => false });
  await settled();
  console.error = quiet;
  assert.equal(refused.log.at(-1), "<failed>");
  assert.equal(silent.log.at(-1), "<failed>");
  assert.ok(!silent.log.includes("connected"));
});
