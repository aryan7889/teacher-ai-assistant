/** Saving, correcting and removing a student's parent. */
import { randomInt } from "node:crypto";
import { all, hashPin, one, run, transaction, type Row } from "../db.ts";
import { listApproved } from "../notes/store.ts";
import { queueNotes, removeStudentFromCalls } from "./queue.ts";

/** The demo languages (spec). */
export const languages = { "en-IN": "English", "hi-IN": "Hindi" } as const;
export type Language = keyof typeof languages;
export type ParentInput = { name: string; phone: string; language: Language };
export type Parent = ParentInput & { id: number; students: string[] };

/** Feedback approved before the parent was saved still reaches them, if it is this recent. */
const CATCH_UP_DAYS = 7;

const toParent = (row: Row): Parent => ({
  id: Number(row.id),
  name: String(row.name),
  phone: String(row.phone),
  language: row.language as Language,
  students: all("SELECT name FROM students WHERE guardian_id = ? ORDER BY roll_no, id", row.id).map((s) => String(s.name)),
});
const newPin = () => String(randomInt(10_000)).padStart(4, "0");

export function parentOf(studentId: number): Parent | null {
  const row = one("SELECT g.* FROM guardians g JOIN students s ON s.guardian_id = g.id WHERE s.id = ?", studentId);
  return row ? toParent(row) : null;
}

/** Ten digits, as they are stored. Accepts +91, a leading 0, spaces and dashes. 0000… numbers are for invented parents. */
export function readPhone(text: string) {
  const digits = text.replace(/[\s()-]/g, "").match(/^(?:\+?91|0)?(\d{10})$/)?.[1];
  return digits && /^([6-9]\d{9}|0000\d{6})$/.test(digits) ? digits : null;
}

export type SaveResult =
  | { status: "saved"; name: string; /** Only for a new parent, and only this once. */ pin: string | null }
  | { status: "missing" }
  /** The number is already somebody's. The teacher has to say whether it is the same person. */
  | { status: "taken"; parent: Parent };

export function saveParent(studentId: number, input: ParentInput, sameParent = false, now = new Date()): SaveResult {
  return transaction(() => {
    if (!one("SELECT id FROM students WHERE id = ?", studentId)) return { status: "missing" };
    const current = parentOf(studentId);
    const owner = one("SELECT * FROM guardians WHERE phone = ?", input.phone);

    if (current) {
      if (owner && owner.id !== current.id) return { status: "taken", parent: toParent(owner) };
      run("UPDATE guardians SET name = ?, phone = ?, language = ? WHERE id = ?", input.name, input.phone, input.language, current.id);
      return { status: "saved", name: input.name, pin: null };
    }

    if (owner && !sameParent) return { status: "taken", parent: toParent(owner) };
    const pin = owner ? null : newPin();
    const id = owner?.id ?? run("INSERT INTO guardians (name, phone, language, pin_hash) VALUES (?, ?, ?, ?)", input.name, input.phone, input.language, hashPin(pin!)).lastInsertRowid;
    run("UPDATE students SET guardian_id = ? WHERE id = ?", id, studentId);

    const from = new Date(now.getTime() - CATCH_UP_DAYS * 86_400_000).toISOString();
    queueNotes(listApproved().filter((n) => n.studentId === studentId && (n.approvedAt ?? "") >= from).map((n) => n.id), now);
    return { status: "saved", name: owner ? String(owner.name) : input.name, pin };
  });
}

/** Unlinks the parent from this student only. "busy" while they are on the phone. */
export function removeParent(studentId: number): "ok" | "missing" | "busy" {
  return transaction(() => {
    if (!parentOf(studentId)) return "missing";
    if (!removeStudentFromCalls(studentId)) return "busy";
    run("UPDATE students SET guardian_id = NULL WHERE id = ?", studentId);
    return "ok";
  });
}

/** For a forgotten PIN. It also ends a lock after too many wrong tries. */
export function resetPin(studentId: number) {
  const parent = parentOf(studentId);
  if (!parent) return null;
  const pin = newPin();
  run("UPDATE guardians SET pin_hash = ?, failed_pin_count = 0, locked_until = NULL WHERE id = ?", hashPin(pin), parent.id);
  return { name: parent.name, pin };
}
