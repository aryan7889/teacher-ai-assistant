import type { ReplyType } from "./types.ts";

/** How a parent replied, in the teacher's words. Null when there is nothing useful to say. */
export const replyLabels: Record<ReplyType, string | null> = {
  agreed: "Agreed to help", declined: "Said no", already_done: "Already done", asked_question: "Asked a question", upset: "Was upset", unclear: null,
};

/** Why a call needs the teacher when a question is the only thing left. Answering it settles the call. */
export const ASKED = "The parent asked something the assistant couldn’t answer.";
