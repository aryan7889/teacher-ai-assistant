/** What the assistant may say about the institute: saved as a draft, read back, then approved by the owner. */
import { countWords, sentence } from "../calls/brief.ts";
import { one, run, transaction } from "../db.ts";
import { learnedInfo } from "../learned/learned.ts";
import { otherNames } from "../notes/rules.ts";
import { listStudents } from "../notes/store.ts";
import type { LanguageName } from "../languages.ts";
import { withHindiAmounts } from "./hindi-amounts.ts";
import { boxes, kindLabels, MAX_BOX, MAX_WORDS, required, type Institute, type InstituteDetails, type InstituteKind } from "./types.ts";

export const NOTHING_APPROVED = "No institute details have been approved.";

/** One line of text. A line break becomes a semicolon where needed, so two fees on two lines don't run together. */
const oneLine = (text: string) =>
  text.split(/\n/).map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean)
    .reduce((all, line) => (!all ? line : `${all}${/[.,;:?!।]$/.test(all) ? "" : ";"} ${line}`), "");

/** From a template, so no model can change a fact. Empty boxes are left out. */
const write = (details: InstituteDetails) =>
  boxes.filter(({ key }) => details[key]).map(({ key, label }) => `${label}: ${sentence(details[key])}`).join("\n");

/** Reads details from a request. A string is the reason they aren't valid, written for the owner. Nothing is ever shortened. */
export function readDetails(value: unknown): InstituteDetails | string {
  const given = (value ?? {}) as Record<string, unknown>;
  if (typeof given.kind !== "string" || !Object.hasOwn(kindLabels, given.kind)) return "Choose School or Coaching.";
  const details = { kind: given.kind as InstituteKind } as InstituteDetails;
  for (const { key, label } of boxes) {
    const text = given[key] ?? "";
    if (typeof text !== "string") return `Check “${label}”.`;
    details[key] = oneLine(text);
    if (details[key].length > MAX_BOX) return `“${label}” has ${details[key].length} characters. Shorten it to ${MAX_BOX}, so that nothing is cut off.`;
  }
  const missing = boxes.filter(({ key }) => required[details.kind].includes(key) && !details[key]);
  if (missing.length) return `Fill in ${missing.map(({ label }) => `“${label}”`).join(" and ")}.`;
  const words = countWords(write(details));
  if (words > MAX_WORDS) return `This is ${words} words in total. Shorten it to ${MAX_WORDS}, so that nothing is cut off.`;
  return details;
}

/** Details saved before a box existed have no text for it. */
const complete = (json: unknown): InstituteDetails => {
  const saved = JSON.parse(String(json));
  return Object.assign({ kind: saved.kind }, ...boxes.map(({ key }) => ({ [key]: saved[key] ?? "" })));
};

export function getInstitute(): Institute {
  const row = one("SELECT * FROM institute WHERE id = 1");
  if (!row) return { draft: null, approved: null, approvedAt: null, waiting: false };
  return {
    draft: complete(row.draft),
    approved: row.approved === null ? null : complete(row.approved),
    approvedAt: row.approved_at as string | null,
    waiting: row.approved === null || JSON.stringify(complete(row.draft)) !== JSON.stringify(complete(row.approved)),
  };
}

/** Calls keep using the approved text until the new one is approved too. */
export function saveDraft(details: InstituteDetails, now = new Date()) {
  run("INSERT INTO institute (id, draft, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET draft = excluded.draft, updated_at = excluded.updated_at", JSON.stringify(details), now.toISOString());
  return getInstitute();
}

/**
 * Approves the draft the owner has just read. Safe to repeat.
 * changed: the saved draft is a different text, perhaps from another window.
 * An array holds the students it names, which callers must never hear.
 */
export function approve(read: InstituteDetails, now = new Date()): Institute | "changed" | string[] {
  return transaction(() => {
    const { draft, waiting } = getInstitute();
    if (!draft || JSON.stringify(read) !== JSON.stringify(draft)) return "changed";
    const named = otherNames({ studentId: null, summary: write(draft), strengths: [], improvements: [] }, listStudents());
    if (named.length) return named;
    if (waiting) run("UPDATE institute SET approved = draft, approved_at = ? WHERE id = 1", now.toISOString());
    return getInstitute();
  });
}

/** Everything the assistant may say about the institute. Only ever approved text: the details, then what the team has answered. */
export function getInstituteInfo() {
  const { approved } = getInstitute();
  return [approved ? write(approved) : NOTHING_APPROVED, learnedInfo()].filter(Boolean).join("\n");
}

/** For the agent's greeting and answers. The same for every call in one language, whoever is calling. */
export function instituteVariables(language: LanguageName) {
  const info = getInstituteInfo();
  return { institute_name: getInstitute().approved?.name ?? "your institute", institute_info: language === "Hindi" ? withHindiAmounts(info) : info };
}
