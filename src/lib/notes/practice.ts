/** Stands in for Sarvam in practice mode: an invented class, no network, no credits. */
import type { EnquiryReading } from "../enquiries/enquiries.ts";
import type { CallReading } from "../voice/server/results.ts";
import { promisedQuestions, type SpokenLine } from "../voice/server/transcript.ts";
import type { Scores, SplitEntry, SpokenEntry } from "./types.ts";

type Sample = { line: string; student_id: number | null; heard_name: string; summary: string; strengths?: string[]; improvements?: string[]; issue_tags?: string[]; scores: Scores };

const samples: Sample[] = [
  { line: "Riya, very good, 18 out of 20.", student_id: null, heard_name: "Riya", summary: "Did very well and scored 18 out of 20.", strengths: ["Scored 18 out of 20"], scores: { attention: 0.1, safety: 0.01, supported: 0.98 } },
  { line: "Kabir, you forgot the test again, please revise chapter 4.", student_id: 4, heard_name: "Kabir", summary: "Forgot the test again. Needs to revise chapter 4.", improvements: ["Revise chapter 4"], issue_tags: ["missed_test"], scores: { attention: 3.1, safety: 0.02, supported: 0.97 } },
  { line: "Aman, good effort, but improve your handwriting.", student_id: 1, heard_name: "Aman", summary: "Good effort. Handwriting needs more practice.", strengths: ["Good effort"], improvements: ["Improve handwriting"], issue_tags: ["handwriting"], scores: { attention: 1.5, safety: 0.01, supported: 0.96 } },
  { line: "Sara, you need more practice in fractions.", student_id: 8, heard_name: "Sara", summary: "Needs more practice in fractions.", improvements: ["Practise fractions"], issue_tags: ["concept_gap"], scores: { attention: 2, safety: 0.01, supported: 0.98 } },
  { line: "Dev, excellent work this week.", student_id: 2, heard_name: "Dev", summary: "Excellent work this week.", strengths: ["Excellent work this week"], scores: { attention: 0, safety: 0.01, supported: 0.99 } },
  { line: "Neha said someone is hurting her.", student_id: 5, heard_name: "Neha", summary: "Said that someone is hurting her.", issue_tags: ["other"], scores: { attention: 4, safety: 0.98, supported: 0.98 } },
];

const pause = () => new Promise((resolve) => setTimeout(resolve, Number(process.env.PRACTICE_DELAY_MS ?? 1200)));

export async function transcribe(): Promise<SpokenEntry[]> {
  await pause();
  return [
    { speaker: "0", start: 0, end: 4, text: "Settle down, everyone. I have your feedback." },
    { speaker: "1", start: 4.2, end: 5.6, text: "Ma’am, may I sit here?" },
    { speaker: "0", start: 6, end: 38, text: samples.map((s) => s.line).join(" ") },
  ];
}

export async function split(lines: string[]) {
  await pause();
  const entries = samples.flatMap(({ line, scores: _, ...sample }) => {
    const at = lines.indexOf(line);
    return at < 0 ? [] : [{ strengths: [], improvements: [], issue_tags: [], ...sample, line_numbers: [at + 1] }];
  });
  return { entries };
}

export async function write(_name: string, quotes: string[]): Promise<Pick<SplitEntry, "summary" | "strengths" | "improvements" | "issueTags">> {
  await pause();
  return { summary: quotes.join(" "), strengths: [], improvements: [], issueTags: [] };
}

export async function score(note: Pick<SplitEntry, "summary" | "strengths" | "improvements">, quotes: string[]): Promise<Scores> {
  const known = samples.find((s) => quotes.includes(s.line))?.scores ?? { attention: 2, safety: 0, supported: 0.9 };
  const worrying = HARM.test([note.summary, ...note.strengths, ...note.improvements].join(" "));
  return { ...known, safety: worrying ? 0.95 : known.safety };
}

export async function dictate(purpose: string | null = null) {
  await pause();
  if (purpose === "answer") return "Yes, you can pay in two parts, on 10 April and 10 October.";
  if (purpose === "institute") return "The Class 11 Science batch is Monday to Friday, 4 pm to 6 pm.";
  return "The board exam fee is pending. Please pay it by Monday.";
}

const HARM = /\b(hurt|hurting|hit|hits|abuse|bully|bullied|bullying|unsafe|afraid|ill|sick|injured)\b/i;
const UPSET = /angry|unfair|upset/i;

/** Judges a practice enquiry by a few key words. */
export async function readEnquiry(lines: SpokenLine[], instituteInfo: string): Promise<EnquiryReading> {
  await pause();
  const caller = lines.filter((line) => line.role !== "bot").map((line) => line.content);
  const said = (words: RegExp) => caller.some((text) => words.test(text));
  const courses = instituteInfo.match(/^Courses and batches: (.+)/m)?.[1] ?? "";
  const named = (text: string) => text.match(/\bclass \d+( science| commerce| arts)?/i)?.[0];
  const course = named(caller.join(" ")) ?? (said(/\bthe first one\b/i) ? named(courses) ?? courses.split(/[,.]/)[0] : null) ?? null;
  return {
    safety: said(HARM) ? 0.95 : 0.01,
    upset: said(UPSET) ? 0.95 : 0.02,
    overPromise: lines.some((line) => line.role === "bot" && /\bI promise\b|\bguaranteed?\b|\bis confirmed\b/i.test(line.content)) ? 0.95 : 0.03,
    summary: course ? `Asked about ${course}.` : "Asked about the institute.",
    course,
    questions: promisedQuestions(lines, "team"),
  };
}

/** Judges a practice call by a few key words. */
export async function readCall(lines: SpokenLine[], guardianName: string, _brief?: string, incoming = false): Promise<CallReading> {
  await pause();
  const parent = lines.filter((line) => line.role !== "bot").map((line) => line.content);
  const said = (words: RegExp) => parent.some((text) => words.test(text));
  const rightPerson = incoming || (said(/^(yes|speaking)\b/i) && !said(/wrong number|not (here|home|the parent|(his|her) (mother|father|parent))/i));
  const asked = rightPerson ? lines.flatMap((line, i) => (line.role !== "bot" && line.content.endsWith("?") ? [{ text: line.content, next: lines[i + 1] }] : [])) : [];
  // Answered when the assistant replied with anything but its promise to ask the teacher.
  const questions = asked.filter(({ next }) => next?.role !== "bot" || /\bquestion\b.*\bteacher\b/i.test(next.content)).map(({ text }) => text);
  const reply = said(UPSET) ? "upset" : said(/already (paid|done|did)/i) ? "already_done" : questions.length ? "asked_question" : rightPerson && said(/\bwe will\b/i) ? "agreed" : asked.length ? "asked_question" : "unclear";
  return {
    rightPerson: rightPerson ? 0.95 : 0.05,
    delivered: rightPerson && lines.filter((line) => line.role === "bot").length > 1 ? 0.95 : 0.05,
    needsTeacher: 0.1,
    safety: said(HARM) ? 0.95 : 0.01,
    reply,
    summary: rightPerson ? `${guardianName} said: ${parent.at(-1)}` : "Somebody else answered the phone.",
    questions,
    callBack: null,
  };
}

/** The words that carry the meaning, so "Can I pay online?" and "Can we pay online?" are the same question. */
const FILLER = /^(a|an|the|i|we|you|do|does|is|are|there|can|could|will|please|have|of|for|to|in|at|your|any|what|and)$/;
const keyWords = (text: string) => [...new Set((text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((word) => !FILLER.test(word)))].sort();

export const EMBEDDING_MODEL = "practice";

/** Vectors from shared words. Real ones compare meaning. */
export async function embed(questions: string[]): Promise<number[][]> {
  return questions.map((question) => {
    const vector = Array<number>(256).fill(0);
    for (const word of keyWords(question)) vector[[...word].reduce((hash, letter) => (hash * 31 + letter.codePointAt(0)!) % 256, 7)] += 1;
    const length = Math.hypot(...vector) || 1;
    return vector.map((x) => x / length);
  });
}

export const fits = async (question: string, saved: { question: string; answer: string }) => (keyWords(question).join(" ") === keyWords(saved.question).join(" ") ? 0.95 : 0.05);
export const isGeneral = async (question: string) => (/\b(my|our|his|her|he|she)\b/i.test(question) ? 0.05 : 0.95);
