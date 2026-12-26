import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { run } = await import("../db.ts");
const { getBrief } = await import("../calls/brief.ts");
const queue = await import("../calls/queue.ts");
const store = await import("../notes/store.ts");
const messages = await import("./messages.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const now = new Date();
const DEV = 2, KABIR = 4, SARA = 8;
const input = (over: object = {}) => ({ text: "The board fee is pending.", type: "fee", dueAt: null, studentIds: [KABIR], ...over });
function send(over: object = {}) {
  const message = messages.readMessage(input(over), now);
  assert.ok(typeof message !== "string", String(message));
  return messages.createMessage(message, now).id;
}

test("nothing is queued until the message is approved, and approving twice changes nothing", () => {
  const id = send();
  assert.deepEqual(queue.listQueue(now), []);
  assert.equal(messages.approveMessage(id, now)!.status, "approved");
  messages.approveMessage(id, now);
  assert.deepEqual(queue.listQueue(now).map((c) => [c.guardianName, c.items.length, c.reason]), [["Farah Khan", 1, "Fee message"]]);
  assert.equal(messages.approveMessage(99, now), null);
});

test("Kabir's feedback and fee message are one call with two items", () => {
  store.addNote(null, { studentId: KABIR, heardName: "Kabir", summary: "Forgot the test.", strengths: [], improvements: [], issueTags: [], quotes: [], attention: 3, safety: 0, supported: 1, studentSure: true, textSure: true, status: "approved" }, now.toISOString());
  queue.queueNotes([3], now);
  messages.approveMessage(send(), now);
  const list = queue.listQueue(now);
  assert.deepEqual(list.map((c) => c.items.map((i) => i.kind)), [["feedback", "message"]]);
  assert.match(getBrief(list[0].id, now), /Forgot the test[\s\S]*School message for Kabir Khan: The board fee is pending\./);
});

test("two children of one parent hear a message once, with its date", () => {
  const dueAt = `${new Date(now.getTime() + 5 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}T09:00:00+05:30`;
  messages.approveMessage(send({ studentIds: [DEV, SARA], dueAt }), now);
  const [call] = queue.listQueue(now);
  const brief = getBrief(call.id, now);
  assert.equal(brief.match(/fee is pending/g)!.length, 1);
  assert.match(brief, /for Dev Nair and Sara Nair, date \d+ \w+ at 09:00:/);
});

test("a message never names a child to another family", () => {
  const read = (text: string, studentIds: number[]) => messages.readMessage(input({ text, studentIds }), now);
  assert.match(String(read("Kabir has not paid the fee.", [KABIR, SARA])), /names Kabir/);
  assert.equal(typeof read("Kabir has not paid the fee.", [KABIR]), "object");
  assert.equal(typeof read("Dev and Sara have a class together.", [DEV, SARA]), "object", "one family");
  assert.match(String(read("Riya Verma did not pay.", [6])), /names Riya/);
});

test("a message has to be complete", () => {
  const refused: [object, RegExp][] = [
    [{ text: " " }, /Write or speak/], [{ text: "x".repeat(301) }, /under 300/], [{ type: "party" }, /kind/], [{ dueAt: "soon" }, /date/],
    [{ dueAt: "2020-01-01" }, /passed/], [{ studentIds: [] }, /student/], [{ studentIds: [99] }, /student/],
  ];
  for (const [over, reason] of refused) assert.match(String(messages.readMessage(input(over), now)), reason);
  assert.equal(typeof messages.readMessage(null), "string");
});

test("the list shows how many parents have heard it, and only drafts can be deleted", () => {
  const id = send({ studentIds: [DEV, SARA, KABIR] });
  const draft = send();
  messages.approveMessage(id, now);
  run("UPDATE call_items SET delivered = 1 WHERE student_id = ?", SARA);
  const [, first] = messages.listMessages();
  assert.deepEqual([first.parents, first.heard, first.students.length], [2, 1, 3]);
  assert.equal(messages.deleteDraft(draft), true);
  assert.equal(messages.deleteDraft(id), false);
  assert.equal(messages.listMessages().length, 1);
});
