/**
 * The call list: one waiting call per parent, and the only code that changes a call's status.
 * Every function that writes does so in one transaction.
 */
import { all, one, run, transaction, type Row } from "../db.ts";
import { getNote } from "../notes/store.ts";
import { maySay, readItems } from "./items.ts";
import { linesInUse, overIfBegunBefore } from "./lines.ts";
import { combine, compareCalls } from "./priority.ts";
import { goodNewsDelayMinutes, insideCallHours, MAX_ACTIVE_CALLS, maxAttempts, RING_SECONDS } from "./settings.ts";
import type { CallOutcome, CallStatus, ItemKind, QueuedCall } from "./types.ts";

/** Kept in the list for a day after they end, so the teacher sees how they went. */
const SHOW_FINISHED_MS = 86_400_000;

const job = (id: number) => one("SELECT * FROM call_jobs WHERE id = ?", id);
const waitingCall = (guardianId: number) => one("SELECT * FROM call_jobs WHERE guardian_id = ? AND direction = 'outgoing' AND status = 'waiting'", guardianId);

// ---------- Filling the list ----------

/** Adds approved notes to each parent's waiting call. Repeating it changes nothing. */
export function queueNotes(noteIds: number[], now = new Date()) {
  transaction(() => {
    for (const id of noteIds) {
      const note = getNote(id);
      if (!maySay(note) || note.studentId === null) throw new Error("Only approved notes can be queued");
      add(note.studentId, "feedback", id, now);
    }
  });
}

/** Adds an approved school message to the call of every parent it is for. */
export function queueMessage(messageId: number, now = new Date()) {
  transaction(() => {
    if (one("SELECT status FROM school_messages WHERE id = ?", messageId)?.status !== "approved") throw new Error("Only approved messages can be queued");
    for (const { student_id } of all("SELECT student_id FROM message_targets WHERE message_id = ? ORDER BY student_id", messageId)) add(Number(student_id), "message", messageId, now);
  });
}

/** Adds the teacher's answer to the call of the parent who asked. */
export function queueAnswer(questionId: number, now = new Date()) {
  transaction(() => {
    const question = one("SELECT * FROM questions WHERE id = ?", questionId);
    if (question?.status !== "answered") throw new Error("Only answered questions can be queued");
    // The answer goes to whoever asked, even if that child's parent has changed since.
    // A question about no child in particular still needs one of theirs to hang on.
    const student = one("SELECT id FROM students WHERE guardian_id = ? ORDER BY id = ? DESC, roll_no", question.guardian_id, question.student_id)?.id;
    if (student) add(Number(student), "answer", questionId, now);
  });
}

function add(studentId: number, kind: ItemKind, sourceId: number, now: Date) {
  const guardianId = one("SELECT guardian_id FROM students WHERE id = ?", studentId)?.guardian_id;
  if (!guardianId) return; // Nobody to call.
  const known = one(
    `SELECT i.id FROM call_items i JOIN call_jobs j ON j.id = i.call_job_id
     WHERE j.guardian_id = ? AND i.student_id = ? AND i.kind = ? AND i.source_id = ? AND (j.direction = 'outgoing' OR i.delivered = 1)`,
    guardianId, studentId, kind, sourceId,
  );
  if (known) return;
  const id = Number(waitingCall(Number(guardianId))?.id
    ?? run("INSERT INTO call_jobs (guardian_id, direction, band, priority, created_at) VALUES (?, 'outgoing', 'later', 0, ?)", guardianId, now.toISOString()).lastInsertRowid);
  run("INSERT INTO call_items (call_job_id, student_id, kind, source_id) VALUES (?, ?, ?, ?)", id, studentId, kind, sourceId);
  saveRank(job(id)!, now);
}

/** Before a parent is unlinked. False, with nothing changed, while they are on the phone. */
export function removeStudentFromCalls(studentId: number, now = new Date()) {
  return transaction(() => {
    releaseStale(now);
    const guardianId = Number(one("SELECT guardian_id FROM students WHERE id = ?", studentId)?.guardian_id);
    if (one("SELECT id FROM call_jobs WHERE guardian_id = ? AND status = 'in_call'", guardianId)) return false;
    const waiting = waitingCall(guardianId);
    if (waiting) {
      run("DELETE FROM call_items WHERE call_job_id = ? AND student_id = ?", waiting.id, studentId);
      rankOrCancel(waiting, now);
    }
    return true;
  });
}

// ---------- Reading the list ----------

/** Worked out from the items each time, because a message becomes urgent as its due time gets closer. */
function rankOf(row: Row, now: Date) {
  const items = readItems(Number(row.id), now);
  const rank = combine(items.map((item) => item.rank));
  const delay = goodNewsDelayMinutes() * 60_000;
  const afterDelay = rank.band === "later" && delay ? new Date(Date.parse(String(row.created_at)) + delay).toISOString() : null;
  // A time that was asked for and has passed says nothing any more.
  const askedFor = row.call_after !== null && String(row.call_after) > now.toISOString() ? String(row.call_after) : null;
  const earliestAt = [afterDelay, askedFor].filter((at) => at !== null).sort().at(-1) ?? null;
  return { items, ...rank, earliestAt, createdAt: String(row.created_at), id: Number(row.id) };
}

function saveRank(row: Row, now: Date) {
  const { band, priority, earliestAt } = rankOf(row, now);
  run("UPDATE call_jobs SET band = ?, priority = ?, earliest_at = ? WHERE id = ?", band, priority, earliestAt, row.id);
}

const rankedWaiting = (now: Date) => all("SELECT * FROM call_jobs WHERE direction = 'outgoing' AND status = 'waiting'").map((row) => ({ row, ...rankOf(row, now) })).sort(compareCalls);

/** Calls in progress, then waiting calls in calling order, then calls that ended in the last day. */
export function listQueue(now = new Date()): QueuedCall[] {
  releaseStale(now);
  const since = new Date(now.getTime() - SHOW_FINISHED_MS).toISOString();
  const rows = [
    ...all("SELECT * FROM call_jobs WHERE direction = 'outgoing' AND status = 'in_call' ORDER BY started_at, id"),
    ...rankedWaiting(now).map(({ row }) => row),
    ...all("SELECT * FROM call_jobs WHERE direction = 'outgoing' AND status IN ('done', 'needs_teacher', 'no_answer') AND started_at >= ? ORDER BY started_at DESC, id", since),
  ];
  return rows.map((row) => {
    const { items, band, priority, earliestAt } = rankOf(row, now);
    const waiting = row.status === "waiting";
    const main = items.reduce<(typeof items)[number] | null>((top, item) => (!top || compareCalls({ ...item.rank, createdAt: "", id: item.id }, { ...top.rank, createdAt: "", id: top.id }) < 0 ? item : top), null);
    const students = [...new Set(items.map((item) => item.studentName))];
    return {
      id: Number(row.id),
      guardianName: String(one("SELECT name FROM guardians WHERE id = ?", row.guardian_id)!.name),
      students,
      band: waiting ? band : (row.band as QueuedCall["band"]),
      reason: !main ? "" : students.length > 1 ? `${main.studentName.split(" ")[0]}: ${main.reason}` : main.reason,
      status: row.status as CallStatus,
      ringing: row.status === "in_call" && row.answered_at === null,
      attempts: Number(row.attempts),
      earliestAt: waiting ? earliestAt : null,
      items: items.map(({ kind, studentName }) => ({ kind, studentName })),
    };
  });
}

// ---------- Making calls ----------

/** Rings the next parents in order, up to 3 calls at once. */
export function startCalls(now = new Date()): { started: number[]; reason?: "outside_hours" | "busy" } {
  return transaction(() => {
    releaseStale(now);
    if (!insideCallHours(now)) return { started: [], reason: "outside_hours" };
    const active = all("SELECT guardian_id FROM call_jobs WHERE status = 'in_call'");
    const free = MAX_ACTIVE_CALLS - linesInUse(now);
    if (free <= 0) return { started: [], reason: "busy" };
    const started = rankedWaiting(now)
      .filter(({ row, earliestAt, items }) => items.length && (!earliestAt || earliestAt <= now.toISOString()) && !active.some((a) => a.guardian_id === row.guardian_id))
      .slice(0, free);
    for (const { id, band, priority } of started) {
      run("UPDATE call_jobs SET status = 'in_call', band = ?, priority = ?, attempts = attempts + 1, started_at = ?, answered_at = NULL, session_token_hash = NULL WHERE id = ?", band, priority, now.toISOString(), id);
    }
    return { started: started.map(({ id }) => id) };
  });
}

/** The call now ringing for this parent, or null. */
export function ringingCall(guardianId: number, now = new Date()): number | null {
  releaseStale(now);
  const row = one("SELECT id FROM call_jobs WHERE guardian_id = ? AND direction = 'outgoing' AND status = 'in_call' AND answered_at IS NULL", guardianId);
  return row ? Number(row.id) : null;
}

/** True for only one caller, even if two phones answer together. */
export function markAnswered(callJobId: number, tokenHash: string, now = new Date()) {
  releaseStale(now);
  return run(
    "UPDATE call_jobs SET answered_at = ?, session_token_hash = ? WHERE id = ? AND direction = 'outgoing' AND status = 'in_call' AND answered_at IS NULL",
    now.toISOString(), tokenHash, callJobId,
  ).changes === 1;
}

/** True while this parent is talking on a call we made. */
export const isTalking = (guardianId: number) =>
  one("SELECT id FROM call_jobs WHERE guardian_id = ? AND direction = 'outgoing' AND status = 'in_call' AND answered_at IS NOT NULL", guardianId) !== undefined;

/** A parent who calls in hears whatever is waiting for them. Any earlier unfinished call of theirs ends. */
export function openIncomingCall(guardianId: number, tokenHash: string, now = new Date()) {
  return transaction(() => {
    run("UPDATE call_jobs SET status = 'cancelled' WHERE guardian_id = ? AND direction = 'incoming' AND status = 'in_call'", guardianId);
    // Their phone was ringing, so this call takes its place, and that try doesn't count.
    const ringing = one("SELECT * FROM call_jobs WHERE guardian_id = ? AND direction = 'outgoing' AND status = 'in_call' AND answered_at IS NULL", guardianId);
    if (ringing) {
      const attempts = Number(ringing.attempts) - 1;
      run("UPDATE call_jobs SET attempts = ? WHERE id = ?", attempts, ringing.id);
      notDelivered({ ...ringing, attempts }, now);
    }
    const waiting = waitingCall(guardianId);
    const at = now.toISOString();
    const id = Number(run(
      "INSERT INTO call_jobs (guardian_id, direction, band, priority, status, session_token_hash, created_at, started_at, answered_at) VALUES (?, 'incoming', ?, ?, 'in_call', ?, ?, ?, ?)",
      guardianId, waiting?.band ?? "next", waiting?.priority ?? 0, tokenHash, at, at, at,
    ).lastInsertRowid);
    if (waiting) run("INSERT INTO call_items (call_job_id, student_id, kind, source_id) SELECT ?, student_id, kind, source_id FROM call_items WHERE call_job_id = ? ORDER BY id", id, waiting.id);
    return id;
  });
}

// ---------- Ending calls ----------

/** Saves how an answered call went. Returns false, and changes nothing, if the call has already ended. */
export function finishCall(callJobId: number, outcome: CallOutcome, now = new Date()) {
  return transaction(() => {
    const row = job(callJobId);
    if (row?.status !== "in_call" || row.answered_at === null) return false;
    const at = now.toISOString();
    run("INSERT INTO call_results (call_job_id, transcript, summary, reply_type, needs_teacher, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      callJobId, outcome.transcript, outcome.summary, outcome.replyType, Number(outcome.needsTeacher), outcome.reason, at);
    for (const { studentId, text } of outcome.questions) {
      // A question can only be about the caller's own child.
      const own = studentId !== null && one("SELECT id FROM students WHERE id = ? AND guardian_id = ?", studentId, row.guardian_id);
      run("INSERT INTO questions (guardian_id, student_id, call_job_id, text, created_at) VALUES (?, ?, ?, ?, ?)", row.guardian_id, own ? studentId : null, callJobId, text, at);
    }
    if (outcome.delivered) {
      run("UPDATE call_items SET delivered = 1 WHERE call_job_id = ?", callJobId);
      if (row.direction === "incoming") removeHeard(row, now);
    }
    if (outcome.needsTeacher) setStatus(callJobId, "needs_teacher");
    else if (outcome.delivered) setStatus(callJobId, "done");
    else {
      if (outcome.callAfter && row.direction === "outgoing") run("UPDATE call_jobs SET call_after = ? WHERE id = ?", outcome.callAfter, callJobId);
      notDelivered(row, now);
    }
    return true;
  });
}

const setStatus = (id: number, status: CallStatus) => run("UPDATE call_jobs SET status = ? WHERE id = ?", status, id);

/** Takes what the parent has just heard out of their waiting call. An empty call is cancelled. */
function removeHeard(incoming: Row, now: Date) {
  const waiting = waitingCall(Number(incoming.guardian_id));
  if (!waiting) return;
  run(`DELETE FROM call_items WHERE call_job_id = ? AND EXISTS (
         SELECT 1 FROM call_items heard WHERE heard.call_job_id = ? AND heard.student_id = call_items.student_id AND heard.kind = call_items.kind AND heard.source_id = call_items.source_id)`,
    waiting.id, incoming.id);
  rankOrCancel(waiting, now);
}

function rankOrCancel(waiting: Row, now: Date) {
  if (one("SELECT id FROM call_items WHERE call_job_id = ?", waiting.id)) saveRank(waiting, now);
  else setStatus(Number(waiting.id), "cancelled");
}

/** Back to waiting while tries are left, then "no answer". An incoming call is never retried; its items are still in the waiting call. */
function notDelivered(row: Row, now: Date) {
  const id = Number(row.id);
  if (row.direction === "incoming") return setStatus(id, "cancelled");
  if (Number(row.attempts) >= maxAttempts()) return setStatus(id, "no_answer");
  // Something may have been approved during the call. One parent, one waiting call, so join them.
  const newer = waitingCall(Number(row.guardian_id));
  if (newer) {
    run("UPDATE OR IGNORE call_items SET call_job_id = ? WHERE call_job_id = ?", id, newer.id);
    run("DELETE FROM call_items WHERE call_job_id = ?", newer.id);
    run("DELETE FROM call_jobs WHERE id = ?", newer.id);
  }
  run("UPDATE call_jobs SET status = 'waiting', answered_at = NULL, session_token_hash = NULL WHERE id = ?", id);
  saveRank(job(id)!, now);
}

/** Ends calls nobody answered, and calls whose page was closed. Runs whenever the list is read, so nothing stays stuck. */
export function releaseStale(now = new Date()) {
  const find = () => all(
    "SELECT * FROM call_jobs WHERE status = 'in_call' AND ((answered_at IS NULL AND started_at < ?) OR answered_at < ?)",
    new Date(now.getTime() - RING_SECONDS * 1000).toISOString(), overIfBegunBefore(now),
  );
  if (find().length) transaction(() => find().forEach((row) => notDelivered(row, now)));
}
