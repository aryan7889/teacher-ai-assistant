/**
 * Finds whether the team has already answered a question. Two steps, because closeness alone is not enough:
 * in a real test "fee for Class 11" was 0.97 close to "fee for Class 12", closer than most true matches.
 * So embeddings pick the nearest few, and a second model says whether that answer really fits.
 */
import { ASKED } from "../calls/labels.ts";
import { all, one, run } from "../db.ts";
import { listToCallBack, setKnown } from "../enquiries/enquiries.ts";
import * as practice from "../notes/practice.ts";
import * as sarvam from "../notes/sarvam.ts";
import { answerQuestion } from "../report/questions.ts";
import { realCalls } from "../voice/server/session.ts";
import { inTime } from "../voice/server/transcript.ts";
import { addLearned, changeLearned } from "./learned.ts";
import type { LearnedInput } from "./types.ts";

type Known = LearnedInput & { id: number };

/** From a real test on 17 pairs in English and Hindi. Unsure ones go to the team, because a wrong answer is worse than a late one. */
const CLOSE = 0.8;
const NEAREST = 3;
const FITS = 0.85;
const GENERAL = 0.5;

const service = () => (realCalls() ? sarvam : practice);
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from(a).reduce((sum, x, i) => sum + x * b[i], 0);

/** Every learned answer with its vector. Missing ones are made now, also after switching between practice and real. */
async function withVectors(only?: number) {
  const { embed, EMBEDDING_MODEL } = service();
  const rows = all("SELECT * FROM learned_answers WHERE ?1 IS NULL OR id = ?1", only ?? null);
  const missing = rows.filter((row) => row.vector === null || row.vector_model !== EMBEDDING_MODEL);
  const made = missing.length ? await embed(missing.map((row) => String(row.question))) : [];
  const vectors = new Map(missing.map((row, i) => [row.id, Float32Array.from(made[i])]));
  for (const [id, vector] of vectors) {
    // Only if nobody changed the question meanwhile.
    run("UPDATE learned_answers SET vector = ?, vector_model = ? WHERE id = ? AND question = ?", new Uint8Array(vector.buffer), EMBEDDING_MODEL, id, rows.find((row) => row.id === id)!.question);
  }
  return rows.map((row) => ({
    known: { id: Number(row.id), question: String(row.question), answer: String(row.answer) },
    vector: vectors.get(row.id) ?? new Float32Array(Uint8Array.from(row.vector as Uint8Array).buffer),
  }));
}

/** The learned answer that fits each question, or null. */
async function findAnswers(questions: string[], only?: number): Promise<(Known | null)[]> {
  if (!questions.length) return [];
  const learned = await withVectors(only);
  if (!learned.length) return questions.map(() => null);
  const { embed, fits } = service();
  const vectors = await embed(questions);
  return Promise.all(questions.map(async (question, i) => {
    const near = learned.map(({ known, vector }) => ({ known, close: dot(vectors[i], vector) })).filter(({ close }) => close >= CLOSE).sort((a, b) => b.close - a.close).slice(0, NEAREST);
    const checked = await Promise.all(near.map(async ({ known }) => ({ known, sure: await fits(question, known) })));
    return checked.filter(({ sure }) => sure >= FITS).sort((a, b) => b.sure - a.sure)[0]?.known ?? null;
  }));
}

/** Matching is an extra. When it fails, the question simply stays with the team. */
async function orNothing<T>(work: Promise<T>, what: string): Promise<T | null> {
  return inTime(work).catch((error) => {
    console.error(`${what}:`, error instanceof Error ? error.message : error);
    return null;
  });
}

/** Saves what the team wrote. The same question asked again gets the new answer, so two can't contradict each other. */
export async function learn(input: LearnedInput, now = new Date()): Promise<{ id: number; replaced: string | null }> {
  const same = await orNothing((async () => {
    const [known] = await findAnswers([input.question]);
    // It has to fit the other way round too. Otherwise a narrow answer would replace a wide one.
    return known && (await service().fits(known.question, input)) >= FITS ? known : null;
  })(), "Similar questions couldn’t be checked");
  if (same && changeLearned(same.id, input, now)) return { id: same.id, replaced: same.question };
  return { id: addLearned(input, now), replaced: null };
}

type Open = { id: number; text: string };

/** Puts the team's answer in the parent's next call, exactly as if the team had answered again. */
function answerForTeam({ id }: Open, known: Known, now: Date) {
  // The team may have changed or removed it while it was being matched.
  if (one("SELECT answer FROM learned_answers WHERE id = ?", known.id)?.answer !== known.answer) return;
  if (answerQuestion(id, known.answer, now).status === 200) run("UPDATE questions SET learned_id = ? WHERE id = ?", known.id, id);
}

/** `calm`: nothing else in that call needs the teacher. A saved text never answers a parent who was upset or spoke of danger. */
const openQuestions = (callJobId: number | null) => all(`
  SELECT q.id, q.text, q.general, (SELECT reason FROM call_results r WHERE r.call_job_id = q.call_job_id ORDER BY r.id DESC LIMIT 1) AS reason
  FROM questions q WHERE q.status = 'open' AND (?1 IS NULL OR q.call_job_id = ?1)`, callJobId)
  .map((row) => ({ id: Number(row.id), text: String(row.text), general: row.general === 1, calm: row.reason === ASKED }));

/** After a parent's call: notes which questions are general, and answers those the team has answered before. */
export async function settleCall(callJobId: number, now = new Date()) {
  await orNothing((async () => {
    const open = openQuestions(callJobId);
    const general = await Promise.all(open.map(({ text }) => service().isGeneral(text)));
    open.forEach(({ id }, i) => run("UPDATE questions SET general = ? WHERE id = ?", general[i] >= GENERAL ? 1 : 0, id));
    const rest = open.filter(({ calm }, i) => calm && general[i] >= GENERAL);
    (await findAnswers(rest.map(({ text }) => text))).forEach((known, i) => known && answerForTeam(rest[i], known, now));
  })(), `The questions of call ${callJobId} couldn’t be matched`);
}

/** After an enquiry: shows the team the answers it already has. New callers aren't called by the assistant. */
export async function settleEnquiry(id: number) {
  await orNothing((async () => {
    const questions = listToCallBack().find((enquiry) => enquiry.id === id)?.questions ?? [];
    (await findAnswers(questions)).forEach((known, i) => known && setKnown(id, questions[i], known.id));
  })(), `The questions of enquiry ${id} couldn’t be matched`);
}

/** After the team saves an answer: uses it for everybody still waiting with the same question. */
export async function settleOthers(learnedId: number, now = new Date()) {
  await orNothing((async () => {
    const parents = openQuestions(null).filter(({ general, calm }) => general && calm);
    const callers = listToCallBack().flatMap((enquiry) => enquiry.questions.filter((_, i) => enquiry.answers[i] === null).map((text) => ({ id: enquiry.id, text })));
    const found = await findAnswers([...parents, ...callers].map(({ text }) => text), learnedId);
    parents.forEach((question, i) => found[i] && answerForTeam(question, found[i], now));
    callers.forEach(({ id, text }, i) => found[parents.length + i] && setKnown(id, text, learnedId));
  })(), "Waiting questions couldn’t be matched");
}
