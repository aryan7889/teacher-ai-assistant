/** What the teacher sees first: who needs them, and what is unfinished. The report can use `listNeedsYou` too, so both show the same number. */
import { listQueue } from "../calls/queue.ts";
import { all, one, run } from "../db.ts";
import { listToCallBack } from "../enquiries/enquiries.ts";
import { listMessages } from "../messages/messages.ts";
import { view } from "../notes/pipeline.ts";
import { listPersonal, listRecordings, listStudents } from "../notes/store.ts";

export type NeedsYou = {
  kind: "note" | "call";
  /** Of the note or the call. */
  id: number;
  /** The three below are null for a note. It may be about the child's home, so the parent is not suggested. */
  callId: number | null;
  guardianName: string | null;
  phone: string | null;
  recordingId: number | null;
  students: string[];
  /** Whose timeline has the conversation. Null when nobody spoke. */
  readOn: number | null;
  reason: string;
  /** general: every family would get the same answer, so it is worth remembering. */
  questions: { id: number; text: string; general: boolean }[];
};
export type Unfinished = { kind: "recording"; id: number; createdAt: string; todo: string } | { kind: "messages"; count: number } | { kind: "calls" | "enquiries"; count: number };

/** How many unfinished recordings Home shows. Older ones are on the class page. */
const RECORDINGS = 3;

/** Serious notes first, then calls, newest first. */
export function listNeedsYou(): NeedsYou[] {
  const students = listStudents();
  const notes = listPersonal().filter((note) => !note.handledAt).map((note): NeedsYou => ({
    kind: "note", id: note.id, callId: null, guardianName: null, phone: null, recordingId: note.recordingId,
    students: [students.find((s) => s.id === note.studentId)?.name ?? (note.heardName ? `“${note.heardName}”` : "No name heard")],
    readOn: null, reason: note.summary, questions: [],
  }));
  const calls = all(`
    SELECT j.id, j.direction, j.status, j.guardian_id, j.handled_at, g.name, g.phone FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id
    WHERE (j.handled_at IS NULL AND j.status IN ('needs_teacher', 'no_answer'))
       OR EXISTS (SELECT 1 FROM questions q WHERE q.call_job_id = j.id AND q.status = 'open' AND q.created_at > coalesce(j.handled_at, ''))
    ORDER BY j.id DESC`).map((row): NeedsYou => {
    const result = one("SELECT reason, summary FROM call_results WHERE call_job_id = ? ORDER BY id DESC", row.id);
    const inCall = all("SELECT DISTINCT s.id, s.name FROM call_items i JOIN students s ON s.id = i.student_id WHERE i.call_job_id = ? ORDER BY s.name", row.id);
    const about = inCall.length ? inCall : all("SELECT id, name FROM students WHERE guardian_id = ? ORDER BY name", row.guardian_id);
    return {
      kind: "call", id: Number(row.id), callId: Number(row.id), guardianName: String(row.name), phone: String(row.phone), recordingId: null,
      students: about.map((s) => String(s.name)),
      readOn: result && about.length && (inCall.length || row.direction === "incoming") ? Number(about[0].id) : null,
      reason: row.status === "no_answer" ? "Couldn’t be reached." : String(result?.reason || result?.summary || "Asked something."),
      questions: all("SELECT id, text, general FROM questions WHERE call_job_id = ? AND status = 'open' AND created_at > ? ORDER BY id", row.id, row.handled_at ?? "").map((q) => ({ id: Number(q.id), text: String(q.text), general: q.general === 1 })),
    };
  });
  return [...notes, ...calls];
}

/** Marks one as handled, or takes that back. False when there is nothing like that to handle. */
export function setHandled(kind: NeedsYou["kind"], id: number, handled: boolean, now = new Date()) {
  const at = handled ? now.toISOString() : null;
  return (kind === "note"
    ? run("UPDATE notes SET handled_at = ? WHERE id = ? AND status = 'teacher_only'", at, id)
    : run("UPDATE call_jobs SET handled_at = ? WHERE id = ?", at, id)
  ).changes === 1;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function todo(recordingId: number) {
  const recording = view(recordingId)!;
  if (recording.status === "failed") return "The notes aren’t ready. Try again";
  if (recording.status === "choose_speaker") return "Choose which voice is yours";
  if (recording.status !== "ready") return "Notes are being written";
  const drafts = recording.notes.filter((n) => n.status === "draft");
  const unclear = drafts.filter((n) => n.reasons.length).length;
  return drafts.length ? `${plural(drafts.length, "note")} to approve${unclear ? `, ${unclear} to check first` : ""}` : null;
}

export function listUnfinished(now = new Date()): Unfinished[] {
  const recordings = listRecordings().filter((r) => r.status !== "approved").flatMap((r): Unfinished[] => {
    const left = todo(r.id);
    return left ? [{ kind: "recording", id: r.id, createdAt: r.createdAt, todo: left }] : [];
  }).slice(0, RECORDINGS);
  const drafts = listMessages().filter((m) => m.status === "draft").length;
  const waiting = listQueue(now).filter((c) => c.status === "waiting").length;
  const callBack = listToCallBack(now).length;
  return [...recordings, ...(drafts ? [{ kind: "messages" as const, count: drafts }] : []), ...(waiting ? [{ kind: "calls" as const, count: waiting }] : []), ...(callBack ? [{ kind: "enquiries" as const, count: callBack }] : [])];
}
