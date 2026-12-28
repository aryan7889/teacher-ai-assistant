/** What the agent may say, built from a template so no model can change a fact (spec 8.6). */
import { all, one } from "../db.ts";
import { REPEAT_DAYS } from "../notes/rules.ts";
import { listApproved } from "../notes/store.ts";
import { maySay, readItems } from "./items.ts";

export const MAX_WORDS = 150;
export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
/** Midnight means that only a date was given. */
function dateAndTime(iso: string) {
  const time = new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return time === "00:00" ? date(iso) : `${date(iso)} at ${time}`;
}
/** Ends with a full stop, unless it already ends like a sentence. */
export const sentence = (text: string) => (/[.?!।]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** Without this line the agent once made up feedback, in a real call, for a child it had been told nothing about. */
export const NO_FEEDBACK = "No feedback to share about";

type Line = { label: string; text: string; optional?: boolean };

/** Approved items only, this parent's children only, under 150 words. */
export function getBrief(callJobId: number, now = new Date()): string {
  const job = one("SELECT j.*, g.name FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id WHERE j.id = ?", callJobId);
  if (!job) throw new Error("No such call");
  const children = all("SELECT id, name FROM students WHERE guardian_id = ? ORDER BY roll_no", job.guardian_id);
  const items = readItems(callJobId, now).filter((item) => children.some((c) => c.id === item.studentId));

  const lines: Line[] = [];
  for (const child of children) {
    const name = String(child.name);
    const own = items.filter((item) => item.studentId === child.id);
    const feedback = own.filter((item) => item.kind === "feedback");
    for (const { note, earlier } of feedback) {
      lines.push({ label: `${name}, feedback from ${date(note.createdAt)}:`, text: sentence(note.summary) });
      if (note.strengths.length) lines.push({ label: `${name}, going well:`, text: sentence(note.strengths.join("; ")), optional: true });
      if (note.improvements.length) lines.push({ label: `${name}, to work on:`, text: sentence(note.improvements.join("; ")), optional: true });
      if (earlier) lines.push({ label: `${name}, earlier on ${date(earlier.createdAt)}:`, text: sentence(earlier.summary), optional: true });
    }
    // A parent who calls in may ask about feedback they have already heard.
    if (job.direction === "incoming" && !feedback.length) {
      const from = new Date(now.getTime() - REPEAT_DAYS * 86_400_000).toISOString();
      const latest = listApproved().find((n) => n.studentId === child.id && n.createdAt >= from && maySay(n));
      if (latest) lines.push({ label: `${name}, feedback from ${date(latest.createdAt)}:`, text: sentence(latest.summary) });
    }
    for (const item of own) {
      if (item.kind === "answer") lines.push({ label: `Answer to the question “${item.question}”:`, text: sentence(item.text) });
    }
  }
  // Once per message, even when it is about two of their children.
  const messages = new Map<number, { names: string[]; text: string; dueAt: string | null }>();
  for (const item of items) {
    if (item.kind !== "message") continue;
    const { names } = messages.get(item.sourceId) ?? messages.set(item.sourceId, { names: [], text: item.text, dueAt: item.dueAt }).get(item.sourceId)!;
    names.push(item.studentName);
  }
  for (const { names, text, dueAt } of messages.values()) {
    lines.push({ label: `School message for ${names.join(" and ")}${dueAt ? `, date ${dateAndTime(dueAt)}` : ""}:`, text: sentence(text) });
  }
  for (const child of children) {
    if (lines.some(({ label }) => label.startsWith(`${child.name}, feedback from`))) continue;
    lines.push({ label: `${NO_FEEDBACK} ${child.name}:`, text: "if asked, say you don’t have it and will pass the question to the teacher." });
  }
  return fit([{ label: "Parent:", text: sentence(String(job.name)) }, ...lines]);
}

/** Drops the extras first, last one first. Only then shortens the longest text, one sentence at a time. */
function fit(lines: Line[]) {
  const write = () => lines.map((l) => `${l.label} ${l.text}`).join("\n");
  while (countWords(write()) >= MAX_WORDS) {
    const extra = lines.findLastIndex((l) => l.optional);
    if (extra >= 0) {
      lines.splice(extra, 1);
      continue;
    }
    const longest = lines.reduce((a, b) => (countWords(b.text) > countWords(a.text) ? b : a));
    const sentences = longest.text.split(/(?<=[.?!।])\s+/);
    if (sentences.length > 1) longest.text = sentences.slice(0, -1).join(" ");
    else if (countWords(longest.text) > 5) longest.text = `${longest.text.split(/\s+/).slice(0, -5).join(" ")}…`;
    else {
      // Nothing long is left, so there are simply too many lines.
      lines.pop();
    }
  }
  return write();
}

