/** School messages: written or spoken by the teacher, approved, then added to each parent's one call. */
import { queueMessage } from "../calls/queue.ts";
import { all, one, run, transaction, type Row } from "../db.ts";
import { otherNames } from "../notes/rules.ts";
import { listStudents } from "../notes/store.ts";
import { MAX_MESSAGE, messageTypes, type MessageType, type NewMessage, type SchoolMessage, type SentMessage } from "./types.ts";

const DAY = 86_400_000;

function toMessage(row: Row): SchoolMessage {
  return {
    id: Number(row.id),
    text: String(row.text),
    type: row.type as MessageType,
    dueAt: row.due_at as string | null,
    studentIds: all("SELECT student_id FROM message_targets WHERE message_id = ? ORDER BY student_id", row.id).map((t) => Number(t.student_id)),
    status: row.status as SchoolMessage["status"],
    createdAt: String(row.created_at),
  };
}

export function getMessage(id: number) {
  const row = one("SELECT * FROM school_messages WHERE id = ?", id);
  return row ? toMessage(row) : null;
}

/** Newest first. */
export function listMessages(): SentMessage[] {
  const students = listStudents();
  return all("SELECT * FROM school_messages ORDER BY id DESC LIMIT 50").map((row) => {
    const message = toMessage(row);
    const count = (sql: string) => Number(one(sql, message.id)!.n);
    return {
      ...message,
      students: students.filter((s) => message.studentIds.includes(s.id)).map((s) => s.name),
      parents: count("SELECT count(DISTINCT s.guardian_id) AS n FROM message_targets t JOIN students s ON s.id = t.student_id WHERE t.message_id = ?"),
      heard: count("SELECT count(DISTINCT j.guardian_id) AS n FROM call_items i JOIN call_jobs j ON j.id = i.call_job_id WHERE i.kind = 'message' AND i.delivered = 1 AND i.source_id = ?"),
    };
  });
}

/** Children this message names to somebody else's parent. Brothers and sisters are fine. */
export function namesToOthers(text: string, studentIds: number[]) {
  const students = listStudents();
  const parents = new Map(all("SELECT id, guardian_id FROM students").map((r) => [Number(r.id), r.guardian_id]));
  return [...new Set(studentIds.flatMap((id) => {
    const parent = parents.get(id);
    const outsiders = students.filter((s) => s.id === id || parent === null || parents.get(s.id) !== parent);
    return otherNames({ studentId: id, summary: text, strengths: [], improvements: [] }, outsiders);
  }))];
}

/** Reads a new message from a request. A string is the reason it isn't valid, written for the teacher. */
export function readMessage(value: unknown, now = new Date()): NewMessage | string {
  const { text, type, dueAt, studentIds } = (value ?? {}) as Record<string, unknown>;
  if (typeof text !== "string" || !text.trim()) return "Write or speak a message first.";
  if (text.trim().length > MAX_MESSAGE) return `Keep the message under ${MAX_MESSAGE} characters, so it fits in a short call.`;
  if (!messageTypes.includes(type as MessageType)) return "Choose what kind of message this is.";
  if (dueAt !== null && (typeof dueAt !== "string" || !Number.isFinite(Date.parse(dueAt)))) return "Check the date.";
  if (dueAt !== null && Date.parse(dueAt) < now.getTime() - DAY) return "That date has already passed.";
  const known = listStudents().map((s) => s.id);
  if (!Array.isArray(studentIds) || !studentIds.length || !studentIds.every((id) => known.includes(id))) return "Choose at least one student.";
  const ids = [...new Set(studentIds as number[])];
  const named = namesToOthers(text, ids);
  if (named.length) return `This names ${named.join(", ")}, and other parents would hear it. Take the name out, or send it only to that child’s parent.`;
  return { text: text.trim().replace(/\s+/g, " "), type: type as MessageType, dueAt: dueAt === null ? null : new Date(dueAt).toISOString(), studentIds: ids };
}

/** Saves a draft. Nothing is queued until it is approved. */
export function createMessage({ text, type, dueAt, studentIds }: NewMessage, now = new Date()) {
  return transaction(() => {
    const id = Number(run("INSERT INTO school_messages (text, type, due_at, created_at) VALUES (?, ?, ?, ?)", text, type, dueAt, now.toISOString()).lastInsertRowid);
    studentIds.forEach((student) => run("INSERT INTO message_targets (message_id, student_id) VALUES (?, ?)", id, student));
    return getMessage(id)!;
  });
}

/** Approves the message and adds it to each parent's call. Safe to repeat. Null when there is no such message. */
export function approveMessage(id: number, now = new Date()) {
  return transaction(() => {
    if (!getMessage(id)) return null;
    run("UPDATE school_messages SET status = 'approved' WHERE id = ?", id);
    queueMessage(id, now);
    return getMessage(id);
  });
}

/** Only a draft can be deleted. An approved message may already have been heard. */
export function deleteDraft(id: number) {
  return transaction(() => {
    if (getMessage(id)?.status !== "draft") return false;
    run("DELETE FROM message_targets WHERE message_id = ?", id);
    run("DELETE FROM school_messages WHERE id = ?", id);
    return true;
  });
}
