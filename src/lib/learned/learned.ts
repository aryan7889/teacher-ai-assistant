/**
 * Answers the team has given to general questions. They stand alone: nothing here says which parent or
 * caller asked, so new callers can hear them too. Only the team's own words get in, never a model's.
 */
import { countWords, sentence } from "../calls/brief.ts";
import { all, one, run } from "../db.ts";
import { contains, otherNames } from "../notes/rules.ts";
import { listStudents } from "../notes/store.ts";
import { MAX_ANSWER, MAX_LEARNED_WORDS, MAX_QUESTION, type Learned, type LearnedInput } from "./types.ts";

export const LEARNED_TITLE = "Answers from the team. If one differs from the details above, the details are right:";

const oneLine = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const digits = (text: string) => text.replace(/\D/g, "");

/** "Tomorrow" would be wrong the day after. */
const PASSING = /(?<![\p{L}\p{M}])(today|tonight|tomorrow|yesterday|(this|next|last|coming) (week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|आज|कल|परसों)(?![\p{L}\p{M}])/iu;

/** Reads a question and its answer from a request. A string is the reason they can't be remembered, written for the team. */
export function readLearned(value: unknown): LearnedInput | string {
  const given = (value ?? {}) as Record<string, unknown>;
  const question = oneLine(given.question);
  const answer = oneLine(given.answer);
  if (!question) return "Write the question first.";
  if (!answer) return "Write an answer first.";
  if (question.length > MAX_QUESTION) return `Keep the question under ${MAX_QUESTION} characters.`;
  if (answer.length > MAX_ANSWER) return `Keep the answer under ${MAX_ANSWER} characters, so it fits in a short call.`;
  const text = `${question} . ${answer}`;
  const parents = all("SELECT name, phone FROM guardians");
  const named = [
    ...otherNames({ studentId: null, summary: text, strengths: [], improvements: [] }, listStudents()),
    ...parents.filter((parent) => contains(text, String(parent.name)) || digits(text).includes(String(parent.phone))).map((parent) => String(parent.name)),
  ];
  if (named.length) return `Everybody who asks would hear about ${[...new Set(named)].join(", ")}. Take that out, or don’t save it for others.`;
  const passing = answer.match(PASSING)?.[0];
  if (passing) return `This is also said on later days, so write the date instead of “${passing}”.`;
  return { question, answer };
}

const write = ({ question, answer }: LearnedInput) => `Q: ${question} A: ${sentence(answer)}`;

/** The most useful first, then the newest. */
export function listLearned(): Learned[] {
  let room = MAX_LEARNED_WORDS;
  return all(`
    SELECT l.*, (SELECT count(*) FROM questions q WHERE q.learned_id = l.id) AS used
    FROM learned_answers l ORDER BY used DESC, l.updated_at DESC, l.id DESC`).map((row) => {
    const learned = { id: Number(row.id), question: String(row.question), answer: String(row.answer), updatedAt: String(row.updated_at), used: Number(row.used) };
    const words = countWords(write(learned));
    const inCalls = words <= room;
    if (inCalls) room -= words;
    return { ...learned, inCalls };
  });
}

/** What the assistant is told in every call. Empty when nothing has been learned. */
export function learnedInfo() {
  const lines = listLearned().filter((learned) => learned.inCalls).map(write);
  return lines.length ? [LEARNED_TITLE, ...lines].join("\n") : "";
}

export function addLearned({ question, answer }: LearnedInput, now = new Date()) {
  return Number(run("INSERT INTO learned_answers (question, answer, updated_at) VALUES (?, ?, ?)", question, answer, now.toISOString()).lastInsertRowid);
}

/** The vector belongs to the old wording, so it is made again when it is next needed. False when there is no such answer. */
export const changeLearned = (id: number, { question, answer }: LearnedInput, now = new Date()) =>
  run("UPDATE learned_answers SET question = ?, answer = ?, vector = NULL, vector_model = NULL, updated_at = ? WHERE id = ?", question, answer, now.toISOString(), id).changes === 1;

export const removeLearned = (id: number) => run("DELETE FROM learned_answers WHERE id = ?", id).changes === 1;

export const answerOf = (id: number) => one("SELECT answer FROM learned_answers WHERE id = ?", id)?.answer as string | undefined;
