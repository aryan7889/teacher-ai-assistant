/** One report for the teacher: who was reached, what they said, and who still needs a personal call. */
import type { ReplyType } from "../calls/types.ts";
import { all, one } from "../db.ts";
import { releaseStale } from "../calls/queue.ts";
import { listNeedsYou, type NeedsYou } from "../home/home.ts";

export const REPORT_DAYS = 7;

export type Reply = {
  callId: number;
  guardianName: string;
  /** The parent called in. */
  incoming: boolean;
  students: string[];
  /** Whose timeline has the conversation. */
  readOn: number | null;
  summary: string;
  replyType: ReplyType;
  at: string;
};
export type Report = {
  /** Parents, not calls. Each parent counts once, by their latest call. */
  reached: number;
  notReached: number;
  /** Parents who are waiting for a call or on the phone now. They may also be counted above. */
  waiting: number;
  needsYou: NeedsYou[];
  /** Only parents who heard the message, newest first. */
  replies: Reply[];
};

export function getReport(now = new Date()): Report {
  releaseStale(now);
  const since = new Date(now.getTime() - REPORT_DAYS * 86_400_000).toISOString();
  const ended = all(`
    SELECT j.id, j.guardian_id, j.direction, g.name, j.status = 'done' OR EXISTS (SELECT 1 FROM call_items i WHERE i.call_job_id = j.id AND i.delivered = 1)
      -- They called when nothing was waiting for them, so there was nothing to miss.
      OR (j.direction = 'incoming' AND NOT EXISTS (SELECT 1 FROM call_items i WHERE i.call_job_id = j.id)) AS heard
    FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id
    WHERE j.status IN ('done', 'needs_teacher', 'no_answer') AND j.started_at >= ? ORDER BY j.started_at, j.id`, since);
  // A parent who called in but missed the message is still in the call list, not "not reached".
  const latest = [...new Map(ended.filter((call) => call.heard || call.direction === "outgoing").map((call) => [call.guardian_id, Boolean(call.heard)])).values()];
  const replies = ended.filter((call) => call.heard).flatMap((call): Reply[] => {
    // Only the last attempt can be the one they heard.
    const result = one("SELECT summary, reply_type, created_at FROM call_results WHERE call_job_id = ? ORDER BY id DESC", call.id);
    if (!result) return [];
    const inCall = all("SELECT DISTINCT s.id, s.name FROM call_items i JOIN students s ON s.id = i.student_id WHERE i.call_job_id = ? ORDER BY s.name", call.id);
    // A parent can also call in when nothing is waiting for them.
    const students = inCall.length ? inCall : all("SELECT id, name FROM students WHERE guardian_id = ? ORDER BY name", call.guardian_id);
    return [{
      callId: Number(call.id), guardianName: String(call.name), incoming: call.direction === "incoming", students: students.map((s) => String(s.name)), readOn: students.length ? Number(students[0].id) : null,
      summary: String(result.summary), replyType: result.reply_type as ReplyType, at: String(result.created_at),
    }];
  });
  return {
    reached: latest.filter(Boolean).length,
    notReached: latest.filter((heard) => !heard).length,
    waiting: Number(one("SELECT count(DISTINCT guardian_id) AS n FROM call_jobs WHERE direction = 'outgoing' AND status IN ('waiting', 'in_call')")!.n),
    needsYou: listNeedsYou(),
    replies: replies.sort((a, b) => b.at.localeCompare(a.at)),
  };
}
