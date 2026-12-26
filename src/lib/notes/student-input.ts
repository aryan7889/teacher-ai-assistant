import type { NewStudent } from "./pipeline.ts";

const MAX_NAME = 60;

/** Reads a new student from a request. Null when it isn't valid. */
export function readStudent(value: unknown): NewStudent | null {
  const { name, className } = (value ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || typeof className !== "string" || name.length > MAX_NAME || className.length > MAX_NAME || !/\p{L}/u.test(name)) return null;
  const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
  return { name: tidy(name), className: tidy(className) || null };
}
