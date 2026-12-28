/** Everything that happened with one student: approved feedback, and the calls about them. */
import { languages } from "../calls/parents.ts";
import type { ItemKind, ReplyType } from "../calls/types.ts";
import { all, one, type Row } from "../db.ts";
import { getRecord, type TestRecord } from "../marks/marks.ts";
import { heldAt, type TakenTest } from "../marks/types.ts";
import { listApproved, listStudents } from "../notes/store.ts";
import type { Note, Student } from "../notes/types.ts";

export type CallEntry = {
  kind: "call";
  at: string;
  callId: number;
  guardianName: string;
  incoming: boolean;
  /** False when the parent did not hear the message, for example because somebody else answered. */
  delivered: boolean;
  /** Null when nobody answered. */
  summary: string | null;
  replyType: ReplyType | null;
  /** What this call was about, for this student only. Feedback has no text; it is in its own entry. */
  topics: { kind: ItemKind; text: string | null }[];
  questions: { text: string; answer: string | null }[];
  conversation: { parent: boolean; text: string }[];
};
export type Timeline = {
  student: Student;
  /** Never the phone number or PIN. */
  guardian: { name: string; language: string } | null;
  timeline: ({ kind: "note"; at: string; note: Note } | { kind: "test"; at: string; taken: TakenTest } | CallEntry)[];
  /** All their tests, with what is coming. */
  record: TestRecord;
};

function readConversation(transcript: unknown) {
  try {
    const lines = JSON.parse(String(transcript));
    if (!Array.isArray(lines)) return [];
    return lines.filter((line) => typeof line?.content === "string" && line.content).map((line) => ({ parent: line.role !== "bot", text: String(line.content) }));
  } catch {
    return [];
  }
}

function topicOf({ kind, source_id }: Row) {
  const text = kind === "message" ? one("SELECT text FROM school_messages WHERE id = ?", source_id)?.text
    : kind === "answer" ? one("SELECT answer FROM questions WHERE id = ?", source_id)?.answer
    : null;
  return { kind: kind as ItemKind, text: text == null ? null : String(text) };
}

function listCalls(studentId: number): CallEntry[] {
  const jobs = all(`
    SELECT j.*, g.name FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id
    WHERE EXISTS (SELECT 1 FROM call_items i WHERE i.call_job_id = j.id AND i.student_id = ?1)
       OR EXISTS (SELECT 1 FROM questions q WHERE q.call_job_id = j.id AND q.student_id = ?1)
       -- A parent who called when nothing was waiting: about any of their children.
       OR (j.direction = 'incoming' AND j.guardian_id = (SELECT guardian_id FROM students WHERE id = ?1)
           AND NOT EXISTS (SELECT 1 FROM call_items i WHERE i.call_job_id = j.id))`, studentId);
  return jobs.flatMap((job): CallEntry[] => {
    const items = all("SELECT kind, source_id, delivered FROM call_items WHERE call_job_id = ? AND student_id = ? ORDER BY id", job.id, studentId);
    const base = { kind: "call" as const, callId: Number(job.id), guardianName: String(job.name), incoming: job.direction === "incoming", topics: items.map(topicOf) };
    const results = all("SELECT * FROM call_results WHERE call_job_id = ? ORDER BY id", job.id);
    const answered = results.map((result, i): CallEntry => ({
      ...base,
      at: String(result.created_at),
      // Items are marked once for the whole job, and only its last attempt can have done that.
      delivered: i === results.length - 1 && (items.some((item) => item.delivered) || (!items.length && job.status !== "cancelled")),
      summary: String(result.summary),
      replyType: result.reply_type as ReplyType,
      questions: all("SELECT text, answer FROM questions WHERE call_job_id = ? AND created_at = ? AND (student_id = ? OR student_id IS NULL) ORDER BY id", job.id, result.created_at, studentId)
        .map((q) => ({ text: String(q.text), answer: q.answer as string | null })),
      conversation: readConversation(result.transcript),
    }));
    if (job.status !== "no_answer") return answered;
    return [...answered, { ...base, at: String(job.started_at ?? job.created_at), delivered: false, summary: null, replyType: null, questions: [], conversation: [] }];
  });
}

/** Newest first. Null when there is no such student. */
export function getTimeline(studentId: number): Timeline | null {
  const student = listStudents().find((s) => s.id === studentId);
  if (!student) return null;
  const guardian = one("SELECT g.name, g.language FROM guardians g JOIN students s ON s.guardian_id = g.id WHERE s.id = ?", studentId);
  const record = getRecord(student);
  const tests = record.taken.map((taken) => ({ kind: "test" as const, at: heldAt(taken.test), taken }));
  const notes = listApproved().filter((note) => note.studentId === studentId).map((note) => ({ kind: "note" as const, at: note.createdAt, note }));
  return {
    student,
    guardian: guardian ? { name: String(guardian.name), language: languages[guardian.language as keyof typeof languages] } : null,
    record,
    timeline: [...notes, ...tests, ...listCalls(studentId)].sort((a, b) => b.at.localeCompare(a.at)),
  };
}
