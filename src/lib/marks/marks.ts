/** Saves class tests, and works out what each student's marks show. */
import { all, one, run, transaction, type Row } from "../db.ts";
import { otherNames } from "../notes/rules.ts";
import { listStudents } from "../notes/store.ts";
import type { Student } from "../notes/types.ts";
import { kindNames, MAX_MARKS, MAX_PARTS, MAX_TEXT, percent, sum, today, type ClassTest, type Part, type TakenTest, type TestInput, type TestKind } from "./types.ts";

export type TestRecord = {
  /** Newest first, absences included. */
  taken: TakenTest[];
  /** Soonest first. */
  coming: ClassTest[];
  /** Held, but nobody's marks are in yet. Newest first. */
  unmarked: ClassTest[];
};

const tidy = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

/** Reads a test from a request. A string is the reason it isn't valid, written for the teacher. */
export function readTest(value: unknown, now = new Date()): TestInput | string {
  const given = (value ?? {}) as Record<string, unknown>;
  const name = tidy(given.name), subject = tidy(given.subject), heldOn = tidy(given.heldOn), startsAt = tidy(given.startsAt) || null;
  if (!name || name.length > MAX_TEXT) return `Name the test, in at most ${MAX_TEXT} characters.`;
  if (!subject || subject.length > MAX_TEXT) return `Type the subject, in at most ${MAX_TEXT} characters.`;
  if (typeof given.kind !== "string" || !Object.hasOwn(kindNames, given.kind)) return "Choose Chapter test or Full syllabus test.";
  if (!isDate(heldOn)) return "Choose the date of the test.";
  if (startsAt && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startsAt)) return "Check the time of the test.";

  if (!Array.isArray(given.parts) || !given.parts.length || given.parts.length > MAX_PARTS) return `Add 1 to ${MAX_PARTS} chapters.`;
  const parts: Part[] = given.parts.map((part) => ({ chapter: tidy(part?.chapter), max: part?.max }));
  if (parts.some(({ chapter }) => !chapter || chapter.length > MAX_TEXT)) return `Name every chapter, in at most ${MAX_TEXT} characters.`;
  if (new Set(parts.map(({ chapter }) => chapter.toLowerCase())).size < parts.length) return "The same chapter is there twice.";
  if (parts.some(({ max }) => !Number.isInteger(max) || max < 1 || max > MAX_MARKS)) return `Give every chapter full marks from 1 to ${MAX_MARKS}.`;

  const students = listStudents();
  const named = otherNames({ studentId: null, summary: [name, subject, ...parts.map((p) => p.chapter)].join(". "), strengths: [], improvements: [] }, students);
  if (named.length) return `Every parent hears these words, so take out the name ${named.join(", ")}.`;

  const results: TestInput["results"] = [];
  for (const row of Array.isArray(given.results) ? given.results : []) {
    const student = students.find((s) => s.id === row?.studentId);
    if (!student || results.some((r) => r.studentId === student.id)) return "Check the list of students, then try again.";
    if (row.marks !== null) {
      const right = Array.isArray(row.marks) && row.marks.length === parts.length
        && row.marks.every((mark: unknown, i: number) => typeof mark === "number" && mark >= 0 && mark <= parts[i].max && Number.isInteger(mark * 2));
      if (!right) return `Check the marks of ${student.name}. Every chapter needs a number from 0 to its full marks.`;
    }
    results.push({ studentId: student.id, marks: row.marks });
  }
  if (results.length && heldOn > today(now)) return "This test is still to come, so it can’t have marks yet.";
  return { name, subject, kind: given.kind as TestKind, heldOn, startsAt, parts, results };
}

const toTest = (row: Row): ClassTest => ({
  id: Number(row.id), name: String(row.name), subject: String(row.subject), kind: row.kind as TestKind, heldOn: String(row.held_on), startsAt: row.starts_at as string | null, parts: JSON.parse(String(row.parts)),
  results: all("SELECT student_id, marks FROM test_results WHERE test_id = ? ORDER BY student_id", row.id).map((r) => ({ studentId: Number(r.student_id), marks: r.marks === null ? null : JSON.parse(String(r.marks)) })),
});

/** Newest first. */
export const listTests = () => all("SELECT * FROM tests ORDER BY held_on DESC, id DESC").map(toTest);
export function getTest(id: number) {
  const row = one("SELECT * FROM tests WHERE id = ?", id);
  return row ? toTest(row) : null;
}

/** Saves what the teacher has read back and approved. Null when the test to change doesn't exist. */
export function saveTest(input: TestInput, id: number | null = null, now = new Date()): ClassTest | null {
  return transaction(() => {
    const values = [input.name, input.subject, input.kind, input.heldOn, input.startsAt, JSON.stringify(input.parts), now.toISOString()];
    if (id === null) id = Number(run("INSERT INTO tests (name, subject, kind, held_on, starts_at, parts, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", ...values).lastInsertRowid);
    else if (!run("UPDATE tests SET name = ?, subject = ?, kind = ?, held_on = ?, starts_at = ?, parts = ?, updated_at = ? WHERE id = ?", ...values, id).changes) return null;
    run("DELETE FROM test_results WHERE test_id = ?", id);
    for (const { studentId, marks } of input.results) run("INSERT INTO test_results VALUES (?, ?, ?)", id, studentId, marks && JSON.stringify(marks));
    return getTest(id);
  });
}

export const deleteTest = (id: number) => run("DELETE FROM tests WHERE id = ?", id).changes === 1;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** This student's own marks only. Nothing here compares them with anybody else. */
export function getRecord(student: Student, now = new Date()): TestRecord {
  const tests = listTests();
  const marksIn = (test: ClassTest) => test.results.find((r) => r.studentId === student.id);
  const mine = tests.filter((test) => marksIn(test));
  const taken = mine.map((test, i): TakenTest => {
    const marks = marksIn(test)!.marks;
    if (!marks) return { test, score: null };
    const earlier = mine.slice(i + 1).filter((t) => same(t.subject, test.subject) && marksIn(t)!.marks);
    const percentIn = (t: ClassTest) => percent(sum(marksIn(t)!.marks!), sum(t.parts.map((p) => p.max)));
    const parts = test.parts.map((part, at) => {
      const last = earlier.find((t) => t.parts.some((p) => same(p.chapter, part.chapter)));
      const place = last ? last.parts.findIndex((p) => same(p.chapter, part.chapter)) : -1;
      return { ...part, marks: marks[at], before: last ? { ...last.parts[place], marks: marksIn(last)!.marks![place], testName: last.name } : null };
    });
    return { test, score: { marks: sum(marks), max: sum(test.parts.map((p) => p.max)), percent: percentIn(test), parts, before: earlier[0] ? { testName: earlier[0].name, percent: percentIn(earlier[0]) } : null } };
  });
  // Tests are for the teacher's own class. A student from another class has one only when marks are entered.
  const others = student.className === null ? tests.filter((test) => !marksIn(test)) : [];
  return {
    taken,
    coming: others.filter((test) => test.heldOn >= today(now) && !test.results.length).reverse(),
    unmarked: others.filter((test) => test.heldOn < today(now) && !test.results.length),
  };
}
