/** Works out how a call went (spec 8.7). Sarvam reads the conversation; the rules here decide. */
import { getBrief } from "../../calls/brief.ts";
import { ASKED } from "../../calls/labels.ts";
import { finishCall } from "../../calls/queue.ts";
import type { CallOutcome, ReplyType } from "../../calls/types.ts";
import { all, one } from "../../db.ts";
import * as practice from "../../notes/practice.ts";
import { SAFETY_LIMIT } from "../../notes/rules.ts";
import * as sarvam from "../../notes/sarvam.ts";
import { realCalls } from "./session.ts";

export type SpokenLine = { role: string; content: string };
export type CallReading = {
  rightPerson: number;
  delivered: number;
  needsTeacher: number;
  safety: number;
  reply: ReplyType;
  summary: string;
  questions: string[];
};
type Child = { id: number; name: string };

const SURE = 0.7;
const TEACHER_LIMIT = 0.5;
/** Shorter than the time after which an unfinished call is released, so a slow reply can't lose the result. */
const READING_MS = 20_000;

const nothingHeard: Omit<CallOutcome, "transcript"> = {
  delivered: false, needsTeacher: false, reason: null, replyType: "unclear", summary: "The call ended before the parent spoke.", questions: [],
};

/** What the agent is told to say when it doesn't know. If the model then lists no question, the parent's words are kept. */
function promisedQuestions(lines: SpokenLine[]) {
  return lines.flatMap(({ role, content }, i) => {
    if (role !== "bot" || !/\bquestion\b.*\bteacher\b/i.test(content)) return [];
    return lines.slice(0, i).findLast((line) => line.role !== "bot")?.content ?? [];
  });
}

/** Whose child a question is about. Null when it could be either. */
function childIn(text: string, children: Child[]) {
  if (children.length === 1) return children[0].id;
  const named = children.filter(({ name }) => text.toLowerCase().includes(name.split(" ")[0].toLowerCase()));
  return named.length === 1 ? named[0].id : null;
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** The model sometimes lists what the assistant asked, or something that isn't a question. */
const askedByPerson = (question: string, lines: SpokenLine[]) =>
  /[?？]/.test(question) && !lines.some((line) => line.role === "bot" && plain(line.content).includes(plain(question)));

/** Plain rules, so the same reading always gives the same result. */
export function decide(reading: CallReading, lines: SpokenLine[], children: Child[]): Omit<CallOutcome, "transcript"> {
  const rightPerson = reading.rightPerson >= SURE;
  const delivered = rightPerson && reading.delivered >= SURE;
  const listed = reading.questions.filter((question) => askedByPerson(question, lines));
  // Somebody else's questions are not the parent's.
  const asked = !rightPerson ? [] : listed.length ? listed : [...new Set(promisedQuestions(lines))];
  const reasons = [
    reading.safety >= SAFETY_LIMIT && "Danger, illness or harm may have been mentioned. Please call personally.",
    reading.reply === "upset" && "The person on the phone was upset.",
    reading.reply === "already_done" && "The parent says this is already done.",
    asked.length > 0 && ASKED,
    // Before the message is delivered this only means "call again", which happens anyway.
    delivered && reading.needsTeacher >= TEACHER_LIMIT && "The parent needs a reply from you.",
  ].filter((reason) => reason !== false);
  return {
    delivered,
    needsTeacher: reasons.length > 0,
    reason: reasons[0] ?? null,
    replyType: reading.reply,
    summary: reading.summary,
    questions: asked.map((text) => ({ studentId: childIn(text, children), text })),
  };
}

async function readCall(callJobId: number, lines: SpokenLine[]) {
  const call = one("SELECT g.id, g.name, j.direction, EXISTS (SELECT 1 FROM call_items i WHERE i.call_job_id = j.id) AS has_items FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id WHERE j.id = ?", callJobId)!;
  const children = all("SELECT id, name FROM students WHERE guardian_id = ?", call.id).map((row) => ({ id: Number(row.id), name: String(row.name) }));
  const incoming = call.direction === "incoming";
  const service = realCalls() ? sarvam : practice;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Reading the call took too long")), READING_MS);
  });
  try {
    const read = await Promise.race([service.readCall(lines, String(call.name), getBrief(callJobId), incoming), tooSlow]);
    // The PIN has already shown who is calling. With nothing waiting for them, there was nothing to deliver.
    if (incoming) read.rightPerson = 1;
    if (incoming && !call.has_items) read.delivered = 1;
    return decide(read, lines, children);
  } finally {
    clearTimeout(timer);
  }
}

const reading = new Set<number>();

/** Saves the result of an answered call. Repeating it changes nothing. */
export async function completeCall(callJobId: number, lines: SpokenLine[]) {
  if (reading.has(callJobId)) return;
  reading.add(callJobId);
  try {
    let result = nothingHeard;
    if (lines.some((line) => line.role !== "bot")) {
      result = await readCall(callJobId, lines).catch((error) => {
        console.error(`Call ${callJobId} couldn’t be read:`, error instanceof Error ? error.message : error);
        // The parent did speak, so the teacher looks at it instead of the parent being called again.
        return { ...nothingHeard, needsTeacher: true, reason: "The call couldn’t be checked. Please read what was said.", summary: "The result of this call is not known." };
      });
    }
    finishCall(callJobId, { ...result, transcript: JSON.stringify(lines) });
  } finally {
    reading.delete(callJobId);
  }
}
