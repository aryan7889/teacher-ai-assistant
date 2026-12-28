/**
 * Calls from people who are not parents yet. Anyone can start one, without a PIN,
 * so nothing here may read students, parents, notes or their questions.
 */
import { linesInUse, overIfBegunBefore } from "../calls/lines.ts";
import { languages, readPhone, type Language } from "../calls/parents.ts";
import { releaseStale } from "../calls/queue.ts";
import { MAX_LINES, maxCallSeconds, maxEnquiriesPerDay, maxEnquiriesPerNumber } from "../calls/settings.ts";
import { all, one, run, transaction, type Row } from "../db.ts";
import { answerOf } from "../learned/learned.ts";
import { getInstitute, getInstituteInfo } from "../institute/institute.ts";
import * as practice from "../notes/practice.ts";
import { SAFETY_LIMIT } from "../notes/rules.ts";
import * as sarvam from "../notes/sarvam.ts";
import type { AgentSettings, CallEngine } from "../voice/client/types.ts";
import { agentFor, callEngine, hashToken, idsFor, newToken, realCalls } from "../voice/server/session.ts";
import { inTime, promisedQuestions, saidByAssistant, type SpokenLine } from "../voice/server/transcript.ts";

export type EnquiryInput = { name: string; phone: string; language: Language };
export type StartedEnquiry = { enquiryId: number; sessionToken: string; engine: CallEngine; maxSeconds: number; agent: AgentSettings };
export type Enquiry = EnquiryInput & {
  id: number;
  /** missed: nobody spoke, or the page was closed. */
  status: "talking" | "new" | "missed";
  conversation: SpokenLine[];
  /** One sentence. Null until the conversation has been read. */
  summary: string | null;
  course: string | null;
  /** What the assistant could not answer. */
  questions: string[];
  /** What the team has already answered to each of them, or null. In the same order. */
  answers: (string | null)[];
  /** Why staff should look at this one first. */
  warning: string | null;
  createdAt: string;
  handledAt: string | null;
};

/** What a model finds in a conversation. `decideEnquiry` applies the rules. */
export type EnquiryReading = { safety: number; upset: number; overPromise: number; summary: string; course: string | null; questions: string[] };

/** Starting values. Adjust them against real calls. */
const OVER_PROMISE_LIMIT = 0.5;
const UPSET_LIMIT = 0.5;
export const UNREAD = "The conversation could not be checked. Please read it.";
const MAX_COURSE = 100;

/** The agent expects this variable, so it is told that there is nothing. */
export const NO_STUDENT = "New enquiry. No student information.";
const MAX_NAME = 40;

/** The name reaches the agent, so it can only look like a name. */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}\u200c\u200d .'’-]*$/u;

/** Reads the form. A string is the reason it isn't valid, written for the caller. */
export function readEnquiry(value: unknown): EnquiryInput | string {
  const { name, phone, language } = (value ?? {}) as Record<string, unknown>;
  const plain = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (!NAME.test(plain) || plain.length > MAX_NAME) return `Enter your name, with letters only and at most ${MAX_NAME} of them.`;
  const number = typeof phone === "string" ? readPhone(phone) : null;
  if (!number) return "Enter a 10-digit mobile number.";
  if (typeof language !== "string" || !Object.hasOwn(languages, language)) return "Choose English or Hindi.";
  return { name: plain, phone: number, language: language as Language };
}

/** The institute's name while enquiries are open, otherwise null. Only an approved coaching centre takes them. */
export function openInstitute() {
  const { approved } = getInstitute();
  return approved?.kind === "coaching" ? approved.name : null;
}

const releaseOld = (now: Date) => run("UPDATE enquiries SET status = 'missed' WHERE status = 'talking' AND created_at < ?", overIfBegunBefore(now));

/**
 * closed: not a coaching centre, or nothing approved. unready: real calls aren't set up.
 * limit: too many today, in all or from this number. Which one isn't said, because the number may be somebody else's.
 */
export function startEnquiry({ name, phone, language }: EnquiryInput, now = new Date()): StartedEnquiry | "closed" | "unready" | "limit" | "busy" {
  // One transaction, so two callers can't both take the last place.
  return transaction(() => {
    if (openInstitute() === null) return "closed";
    const ids = idsFor("enquiry");
    if (!ids) return "unready";
    releaseOld(now);
    releaseStale(now);
    const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
    // A call that failed, or in which nobody spoke, doesn't use up the number. It still counts in the total, which protects the credits.
    const today = one("SELECT count(*) AS n, coalesce(sum(phone = ? AND status <> 'missed'), 0) AS same FROM enquiries WHERE created_at > ?", phone, dayAgo)!;
    if (Number(today.n) >= maxEnquiriesPerDay() || Number(today.same) >= maxEnquiriesPerNumber()) return "limit";
    if (linesInUse(now) >= MAX_LINES) return "busy";
    const sessionToken = newToken();
    const { lastInsertRowid } = run("INSERT INTO enquiries (name, phone, language, session_token_hash, created_at) VALUES (?, ?, ?, ?, ?)", name, phone, language, hashToken(sessionToken), now.toISOString());
    return {
      enquiryId: Number(lastInsertRowid),
      sessionToken,
      engine: callEngine(),
      maxSeconds: maxCallSeconds(),
      agent: agentFor("enquiry", ids, languages[language], name, NO_STUDENT),
    };
  });
}

/** The enquiry this token belongs to, while it is still going on. */
export function sessionEnquiry(token: string, now = new Date()): number | null {
  if (!token) return null;
  const row = one("SELECT id FROM enquiries WHERE session_token_hash = ? AND status = 'talking' AND created_at >= ?", hashToken(token), overIfBegunBefore(now));
  return row ? Number(row.id) : null;
}

/** Saves the conversation. False, with nothing changed, if the enquiry has already ended. */
export function completeEnquiry(id: number, lines: SpokenLine[]) {
  const status = lines.some((line) => line.role !== "bot") ? "new" : "missed";
  return run("UPDATE enquiries SET status = ?, transcript = ? WHERE id = ? AND status = 'talking'", status, JSON.stringify(lines), id).changes === 1;
}

/** Plain rules, so the same reading always gives the same result. The first warning that fits is shown. */
export function decideEnquiry(reading: EnquiryReading, lines: SpokenLine[]): Pick<Enquiry, "summary" | "course" | "questions" | "warning"> {
  // Unlike a parent's, these needn't end in a question mark: "Give me 50 percent off" also needs a person.
  const listed = reading.questions.filter((question) => !saidByAssistant(question, lines));
  return {
    summary: reading.summary,
    course: reading.course?.slice(0, MAX_COURSE) || null,
    questions: listed.length ? listed : promisedQuestions(lines, "team"),
    warning: reading.safety >= SAFETY_LIMIT ? "Danger, illness or harm may have been mentioned. Please call personally."
      : reading.overPromise >= OVER_PROMISE_LIMIT ? "The assistant may have promised something you did not approve. Read the conversation."
      : reading.upset >= UPSET_LIMIT ? "The caller was upset."
      : null,
  };
}

/** Reads a saved conversation. It is already in the list by then, so a failure here only adds a warning. */
export async function checkEnquiry(id: number) {
  const row = one("SELECT * FROM enquiries WHERE id = ? AND status = 'new'", id);
  if (!row) return;
  const { conversation } = toEnquiry(row);
  const service = realCalls() ? sarvam : practice;
  const { summary, course, questions, warning } = await inTime(service.readEnquiry(conversation, getInstituteInfo()))
    .then((reading) => decideEnquiry(reading, conversation))
    .catch((error) => {
      console.error(`Enquiry ${id} couldn’t be read:`, error instanceof Error ? error.message : error);
      return { summary: null, course: null, questions: promisedQuestions(conversation, "team"), warning: UNREAD };
    });
  run("UPDATE enquiries SET summary = ?, course = ?, questions = ?, warning = ? WHERE id = ?", summary, course, JSON.stringify(questions), warning, id);
}

const toEnquiry = (row: Row): Enquiry => {
  const questions: string[] = JSON.parse(String(row.questions));
  const known: Record<string, number> = JSON.parse(String(row.known));
  return {
  id: Number(row.id), name: String(row.name), phone: String(row.phone), language: row.language as Language, status: row.status as Enquiry["status"],
  conversation: row.transcript === null ? [] : JSON.parse(String(row.transcript)),
  summary: row.summary as string | null, course: row.course as string | null, questions, answers: questions.map((question) => (Object.hasOwn(known, question) ? answerOf(known[question]) : undefined) ?? null), warning: row.warning as string | null, createdAt: String(row.created_at), handledAt: row.handled_at as string | null,
  };
};

const questionsOf = (id: number): string[] => JSON.parse(String(one("SELECT questions FROM enquiries WHERE id = ?", id)?.questions ?? "[]"));
export const hasQuestion = (id: number, question: string) => questionsOf(id).includes(question);

/** Notes which learned answer belongs to a question from this enquiry. */
export function setKnown(id: number, question: string, learnedId: number) {
  transaction(() => {
    const known = JSON.parse(String(one("SELECT known FROM enquiries WHERE id = ?", id)?.known ?? "{}"));
    run("UPDATE enquiries SET known = ? WHERE id = ?", JSON.stringify({ ...known, [question]: learnedId }), id);
  });
}

/** Newest first. */
export function listEnquiries(now = new Date()): Enquiry[] {
  releaseOld(now);
  return all("SELECT * FROM enquiries ORDER BY id DESC").map(toEnquiry);
}

/** Warnings first, then questions the assistant couldn't answer, then the rest. */
const place = ({ warning, questions }: Enquiry) => (warning ? 0 : questions.length ? 1 : 2);

/** Everybody staff still have to call back, in the order to call them. Newest first where nothing else decides. */
export function listToCallBack(now = new Date()): Enquiry[] {
  return listEnquiries(now)
    .filter((enquiry) => enquiry.status !== "talking" && !enquiry.handledAt)
    // If the app stopped while one was being read, nobody would finish it.
    .map((enquiry) => (enquiry.status === "new" && !enquiry.summary && enquiry.createdAt < overIfBegunBefore(now) ? { ...enquiry, warning: UNREAD } : enquiry))
    .sort((a, b) => place(a) - place(b));
}

/** Marks a finished enquiry as handled, or takes that back. False when there is no such enquiry. */
export const setEnquiryHandled = (id: number, handled: boolean, now = new Date()) =>
  run("UPDATE enquiries SET handled_at = ? WHERE id = ? AND status <> 'talking'", handled ? now.toISOString() : null, id).changes === 1;
