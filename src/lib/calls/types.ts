/** Shared by the call list, Parent Phone and the report. See docs/API_CONTRACTS.md before changing anything here. */
export type Band = "first" | "next" | "later";
export type CallDirection = "outgoing" | "incoming";
export type CallStatus = "waiting" | "in_call" | "done" | "no_answer" | "needs_teacher" | "cancelled";
export type ItemKind = "feedback" | "message" | "answer";
export type ReplyType = "agreed" | "declined" | "already_done" | "asked_question" | "upset" | "unclear";

/** What `finishCall` needs to know about a call that has ended. */
export type CallOutcome = {
  /** True only when the right person answered and heard the main message, both at least 0.70 sure. */
  delivered: boolean;
  needsTeacher: boolean;
  reason: string | null;
  replyType: ReplyType;
  summary: string;
  transcript: string;
  questions: { studentId: number | null; text: string }[];
  /** When to ring again, if the message was not heard and a time was asked for. */
  callAfter?: string | null;
};

/** One row of the call list, as `GET /api/queue` returns it. */
export type QueuedCall = {
  id: number;
  guardianName: string;
  students: string[];
  band: Band;
  reason: string;
  status: CallStatus;
  ringing: boolean;
  attempts: number;
  /** Not before this time: good news waits so urgent calls go out first, and somebody may have asked to be called later. */
  earliestAt: string | null;
  items: { kind: ItemKind; studentName: string }[];
};
