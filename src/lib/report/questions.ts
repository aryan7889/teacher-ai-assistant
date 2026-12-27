/** The teacher's answers to what parents asked. Each one joins that parent's next call. */
import { ASKED } from "../calls/labels.ts";
import { queueAnswer } from "../calls/queue.ts";
import { all, one, run, transaction } from "../db.ts";
import { setHandled } from "../home/home.ts";
import { namesToOthers } from "../messages/messages.ts";
import { MAX_MESSAGE } from "../messages/types.ts";

export type AnswerResult = { status: 200; question: { id: number; text: string; answer: string; status: "answered" } } | { status: 400 | 404 | 409; error: string };

export function answerQuestion(id: number, value: unknown, now = new Date()): AnswerResult {
  const answer = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!answer) return { status: 400, error: "Write an answer first." };
  if (answer.length > MAX_MESSAGE) return { status: 400, error: `Keep the answer under ${MAX_MESSAGE} characters, so it fits in a short call.` };
  return transaction((): AnswerResult => {
    const question = one("SELECT * FROM questions WHERE id = ?", id);
    if (!question) return { status: 404, error: "This question doesn’t exist." };
    if (question.status !== "open") return { status: 409, error: "This question has already been answered." };
    const children = all("SELECT id FROM students WHERE guardian_id = ?", question.guardian_id).map((s) => Number(s.id));
    if (!children.length) return { status: 409, error: "This parent isn’t linked to a student any more, so the assistant won’t call them. Please call them yourself." };
    const named = namesToOthers(answer, children);
    if (named.length) return { status: 400, error: `This names ${named.join(", ")}, who isn’t this parent’s child. Take the name out.` };

    run("UPDATE questions SET answer = ?, status = 'answered' WHERE id = ?", answer, id);
    queueAnswer(id, now);
    // If questions were the only reason this call needed the teacher, nothing is left to do.
    const call = one("SELECT id, handled_at, (SELECT reason FROM call_results WHERE call_job_id = call_jobs.id ORDER BY id DESC LIMIT 1) AS reason FROM call_jobs WHERE id = ?", question.call_job_id);
    const more = one("SELECT id FROM questions WHERE call_job_id = ? AND status = 'open'", question.call_job_id);
    if (call && !more && call.reason === ASKED && call.handled_at === null) setHandled("call", Number(call.id), true, now);
    return { status: 200, question: { id, text: String(question.text), answer, status: "answered" } };
  });
}
