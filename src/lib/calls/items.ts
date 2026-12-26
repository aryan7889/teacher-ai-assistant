/** Turns the items of a call into the facts behind them. Shared by the call list and the brief. */
import { all, one } from "../db.ts";
import { tagLabel } from "../notes/labels.ts";
import { findRepeats, SAFETY_LIMIT } from "../notes/rules.ts";
import { getNote, listApproved } from "../notes/store.ts";
import type { Note } from "../notes/types.ts";
import { rankAnswer, rankFeedback, rankMessage, type Rank } from "./priority.ts";
import type { ItemKind } from "./types.ts";

export type CallItem = {
  id: number;
  studentId: number;
  studentName: string;
  kind: ItemKind;
  sourceId: number;
  rank: Rank;
  /** Why this item matters, for the call list. */
  reason: string;
} & ({ kind: "feedback"; note: Note; earlier: Note | null } | { kind: "message"; text: string; dueAt: string | null } | { kind: "answer"; question: string; text: string });

const messageLabels: Record<string, string> = { fee: "Fee message", extra_class: "Extra class message", general: "School message" };

/** Checked again here and not only at approval, because this decides what a parent hears. */
export const maySay = (note: Note | undefined): note is Note => note?.status === "approved" && note.safety < SAFETY_LIMIT;

/** The most recent approved note with the same problem in the last 28 days. */
function earlierIssue(note: Note, approved: Note[]) {
  const tags: string[] = findRepeats(note, approved).map((r) => r.tag);
  return approved.find((n) => n.id !== note.id && n.studentId === note.studentId && n.createdAt <= note.createdAt && maySay(n) && n.issueTags.some((tag) => tags.includes(tag))) ?? null;
}

export function readItems(callJobId: number, now: Date): CallItem[] {
  const approved = listApproved();
  return all("SELECT i.*, s.name FROM call_items i JOIN students s ON s.id = i.student_id WHERE i.call_job_id = ? ORDER BY i.id", callJobId).flatMap((row): CallItem[] => {
    const base = { id: Number(row.id), studentId: Number(row.student_id), studentName: String(row.name), sourceId: Number(row.source_id) };
    if (row.kind === "feedback") {
      const note = getNote(base.sourceId);
      if (!maySay(note) || note.studentId !== base.studentId) return [];
      const repeats = findRepeats(note, approved);
      const rank = rankFeedback(note.attention, Math.max(0, ...repeats.map((r) => r.times)));
      const tag = repeats[0]?.tag ?? note.issueTags.find((t) => t !== "other");
      const reason = tag ? tagLabel(tag, repeats) : { first: "Needs attention", next: "Mixed feedback", later: "Good feedback" }[rank.band];
      return [{ ...base, kind: "feedback", note, earlier: earlierIssue(note, approved), rank, reason }];
    }
    if (row.kind === "message") {
      const message = one("SELECT * FROM school_messages WHERE id = ? AND status = 'approved'", base.sourceId);
      if (!message) return [];
      const rank = rankMessage(message.due_at as string | null, now);
      const label = messageLabels[String(message.type)];
      return [{ ...base, kind: "message", text: String(message.text), dueAt: message.due_at as string | null, rank, reason: rank.band === "first" ? `${label}, due soon` : label }];
    }
    const question = one("SELECT * FROM questions WHERE id = ? AND status = 'answered'", base.sourceId);
    return question ? [{ ...base, kind: "answer", question: String(question.text), text: String(question.answer), rank: rankAnswer(), reason: "Answer to a question" }] : [];
  });
}
