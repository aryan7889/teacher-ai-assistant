/** Who is called first (spec 8.4). Plain sums: no database, no network, no AI. */
import type { Band } from "./types.ts";

export type Rank = { band: Band; priority: number };

const order: Band[] = ["first", "next", "later"];
const DAY = 86_400_000;

/** `attention` is Prism's score from 0 to 4. `repeats` counts earlier notes with the same problem in the last 28 days. */
export function rankFeedback(attention: number, repeats: number): Rank {
  return {
    band: attention >= 2.5 ? "first" : attention >= 1.25 ? "next" : "later",
    priority: attention * 20 + Math.min(repeats, 3) * 10,
  };
}

/** Urgent within a day of its due time, and after it. */
export function rankMessage(dueAt: string | null, now: Date): Rank {
  return { band: dueAt && Date.parse(dueAt) <= now.getTime() + DAY ? "first" : "next", priority: 0 };
}

/** The spec gives no rank for an answer to a parent's question. It goes with ordinary messages. */
export const rankAnswer = (): Rank => ({ band: "next", priority: 0 });

/** A combined call takes the highest band and the highest priority among its items. */
export function combine(ranks: Rank[]): Rank {
  return {
    band: order.find((band) => ranks.some((r) => r.band === band)) ?? "later",
    priority: Math.max(0, ...ranks.map((r) => r.priority)),
  };
}

/** Band, then priority, then whoever has waited longest. */
export const compareCalls = (a: Rank & { createdAt: string; id: number }, b: Rank & { createdAt: string; id: number }) =>
  order.indexOf(a.band) - order.indexOf(b.band) || b.priority - a.priority || a.createdAt.localeCompare(b.createdAt) || a.id - b.id;
