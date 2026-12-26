import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { matchesPin, one, run } = await import("../db.ts");
const store = await import("../notes/store.ts");
const { parentOf, readPhone, removeParent, resetPin, saveParent } = await import("./parents.ts");
const queue = await import("./queue.ts");
const { getBrief } = await import("./brief.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const KABIR = 4, SARA = 8;
const lata = { name: "Lata Sen", phone: "0000000100", language: "hi-IN" as const };
function note(studentId: number, daysAgo = 0, status: "approved" | "teacher_only" = "approved") {
  store.addNote(null, {
    studentId, heardName: "x", summary: "Did well.", strengths: [], improvements: [], issueTags: [], quotes: [], attention: 0, safety: status === "approved" ? 0 : 0.9, supported: 1,
    studentSure: true, textSure: true, status,
  }, new Date(Date.now() - daysAgo * 86_400_000 - 1000).toISOString());
  return Number(one("SELECT max(id) AS id FROM notes")!.id);
}
const students = () => queue.listQueue().map((c) => [c.guardianName, c.students]);

test("phone numbers are tidied, and unlikely ones refused", () => {
  assert.deepEqual(["+91 98765-43210", "098765 43210", "9876543210", "0000000001"].map(readPhone), ["9876543210", "9876543210", "9876543210", "0000000001"]);
  assert.deepEqual(["12345", "1234567890", "98765432101", "abc", ""].map(readPhone), [null, null, null, null, null]);
});

test("a new parent gets a PIN, and recent approved feedback joins the call list", () => {
  const arya = store.addStudent("Arya Sen", null, []);
  note(arya);
  note(arya, 8);
  note(arya, 0, "teacher_only");
  assert.deepEqual(queue.listQueue(), []);
  const saved = saveParent(arya, lata);
  assert.ok(saved.status === "saved" && /^\d{4}$/.test(saved.pin!));
  assert.ok(matchesPin(saved.pin!, String(one("SELECT pin_hash FROM guardians WHERE phone = ?", lata.phone)!.pin_hash)));
  assert.deepEqual(queue.listQueue().map((c) => [c.guardianName, c.items.length]), [["Lata Sen", 1]], "not the old one, and never the safety note");
});

test("a number that is already saved is never linked without asking", () => {
  const arya = store.addStudent("Arya Nair", null, []);
  const meera = parentOf(SARA)!;
  const first = saveParent(arya, { ...lata, phone: meera.phone });
  assert.deepEqual(first, { status: "taken", parent: meera });
  assert.equal(parentOf(arya), null);
  assert.deepEqual(saveParent(arya, { ...lata, phone: meera.phone }, true), { status: "saved", name: "Meera Nair", pin: null });
  assert.deepEqual(parentOf(arya)!.students.toSorted(), ["Arya Nair", "Dev Nair", "Sara Nair"]);
  assert.equal(parentOf(SARA)!.name, "Meera Nair", "linking does not rename them");
});

test("details can be corrected, but not to somebody else's number", () => {
  assert.equal(saveParent(KABIR, { name: "Farah K", phone: "0000000200", language: "hi-IN" }).status, "saved");
  assert.deepEqual([parentOf(KABIR)!.name, parentOf(KABIR)!.phone, parentOf(KABIR)!.language], ["Farah K", "0000000200", "hi-IN"]);
  assert.equal(saveParent(KABIR, { ...lata, phone: "0000000001" }, true).status, "taken");
  assert.equal(saveParent(999, lata).status, "missing");
});

test("removing a parent takes only that child out of their call", () => {
  queue.queueNotes([note(SARA), note(2)]);
  assert.deepEqual(students(), [["Meera Nair", ["Sara Nair", "Dev Nair"]]]);
  const [call] = queue.listQueue();
  assert.equal(removeParent(SARA), "ok");
  assert.deepEqual(students(), [["Meera Nair", ["Dev Nair"]]]);
  assert.doesNotMatch(getBrief(call.id), /Sara/);
  assert.equal(removeParent(2), "ok");
  assert.deepEqual(students(), []);
  assert.equal(removeParent(2), "missing");
  // The right parent still gets what the wrong one was going to hear.
  saveParent(SARA, lata);
  assert.deepEqual(students(), [["Lata Sen", ["Sara Nair"]]]);
});

test("a parent who is on the phone cannot be removed", () => {
  process.env.IGNORE_CALL_HOURS = "true";
  queue.queueNotes([note(KABIR)]);
  queue.startCalls();
  assert.equal(removeParent(KABIR), "busy");
  assert.ok(parentOf(KABIR));
});

test("an answer goes to the parent who asked, not to the child's new parent", () => {
  const meera = parentOf(SARA)!;
  run("INSERT INTO questions (guardian_id, student_id, text, answer, status, created_at) VALUES (?, ?, 'When?', 'Monday.', 'answered', '2026-01-01')", meera.id, SARA);
  removeParent(SARA);
  saveParent(SARA, lata);
  queue.queueAnswer(1);
  assert.deepEqual(students(), [["Meera Nair", ["Dev Nair"]]]);
});

test("a new PIN replaces the old one and ends a lock", () => {
  run("UPDATE guardians SET failed_pin_count = 5, locked_until = '2099-01-01' WHERE id = ?", parentOf(KABIR)!.id);
  const { pin } = resetPin(KABIR)!;
  const row = one("SELECT * FROM guardians WHERE id = ?", parentOf(KABIR)!.id)!;
  assert.ok(matchesPin(pin, String(row.pin_hash)));
  assert.deepEqual([row.failed_pin_count, row.locked_until], [0, null]);
  assert.equal(resetPin(999), null);
});
