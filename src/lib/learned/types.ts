import { MAX_MESSAGE } from "../messages/types.ts";

/** An answer the team approved for everybody who asks the same question, also people who are not parents. */
export type Learned = {
  id: number;
  question: string;
  answer: string;
  /** When the team last wrote it. */
  updatedAt: string;
  /** Parents' questions this answered afterwards, without the team. */
  used: number;
  /** False when there was no room for it in what the assistant is given for a call. It still answers questions afterwards. */
  inCalls: boolean;
};
export type LearnedInput = Pick<Learned, "question" | "answer">;

export const MAX_QUESTION = 200;
export const MAX_ANSWER = MAX_MESSAGE;
/** All questions and answers together, in every call. Institute details have their own limit. */
export const MAX_LEARNED_WORDS = 400;
