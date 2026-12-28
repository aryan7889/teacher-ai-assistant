/** Everything the agent gets about a parent's own children: what to tell them, then their tests, for questions. */
import { countWords, getBrief } from "../calls/brief.ts";
import { one } from "../db.ts";
import { listStudents } from "../notes/store.ts";
import { getRecord } from "./marks.ts";
import { change, COMING, heldAt, kindNames, RECORD_TITLE, type ClassTest, type TakenTest } from "./types.ts";

/** Apart from the brief's own limit, so that marks never push out what the teacher wants said. */
export const MAX_RECORD_WORDS = 350;
const TAKEN = 5, COMING_TESTS = 3;

const date = (test: ClassTest) => new Date(heldAt(test)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const time = (test: ClassTest) => (test.startsAt ? ` at ${new Date(heldAt(test)).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : "");
const about = (test: ClassTest) => `${kindNames[test.kind].toLowerCase()} on ${test.parts.map((p) => p.chapter).join(", ")}`;

/** Worked out here, because the model once named the wrong chapter. Nothing when all chapters went equally well. */
function toPractise(parts: { chapter: string; marks: number; max: number }[]) {
  const lowest = Math.min(...parts.map((p) => p.marks / p.max));
  const chapters = parts.filter((p) => p.marks / p.max === lowest).map((p) => p.chapter);
  return chapters.length < parts.length ? ` To practise most: ${chapters.join(", ")}.` : "";
}

function takenLine(name: string, { test, score }: TakenTest, latest: boolean) {
  const start = `${name}, ${test.subject}, ${test.name}, ${date(test)}, ${about(test)}:`;
  if (!score) return `${start} absent, so there are no marks.`;
  const parts = score.parts.map(({ chapter, marks, max, before }) =>
    `${chapter} ${marks} out of ${max}${before ? `, ${change(marks / max, before.marks / before.max)} ${before.marks} out of ${before.max} in ${before.testName}` : ""}`);
  const before = score.before ? `, ${change(score.percent, score.before.percent)} ${score.before.percent} percent in ${score.before.testName}` : "";
  return `${start} ${score.marks} out of ${score.max}, ${score.percent} percent${before}.${parts.length > 1 ? ` By chapter: ${parts.join("; ")}.` : ""}${latest ? toPractise(score.parts) : ""}`;
}

/** Drops the oldest tests first when there is too much to say. */
function recordLines(guardianId: number, now: Date) {
  const lines: { text: string; age: number }[] = [];
  for (const student of listStudents()) {
    if (Number(one("SELECT guardian_id FROM students WHERE id = ?", student.id)!.guardian_id) !== guardianId) continue;
    const { taken, coming, unmarked } = getRecord(student, now);
    taken.slice(0, TAKEN).forEach((each, i) => lines.push({ text: takenLine(student.name, each, each === taken.find((t) => t.score && t.test.subject === each.test.subject)), age: i + 1 }));
    unmarked.slice(0, 1).forEach((test) => lines.push({ text: `${student.name}, ${test.subject}, ${test.name}, ${date(test)}, ${about(test)}: the marks are not ready yet.`, age: 0 }));
    coming.slice(0, COMING_TESTS).forEach((test) => lines.push({ text: `${student.name}, ${COMING}, ${test.subject}, ${test.name}, ${date(test)}${time(test)}, ${about(test)}.`, age: 0 }));
  }
  while (countWords(lines.map((l) => l.text).join("\n")) > MAX_RECORD_WORDS) {
    const oldest = lines.reduce((at, line, i) => (line.age >= lines[at].age ? i : at), 0);
    lines.splice(oldest, 1);
  }
  return lines.map((l) => l.text);
}

export function getCallFacts(callJobId: number, now = new Date()) {
  const brief = getBrief(callJobId, now);
  const lines = recordLines(Number(one("SELECT guardian_id FROM call_jobs WHERE id = ?", callJobId)!.guardian_id), now);
  return lines.length ? `${brief}\n\n${RECORD_TITLE}\n${lines.join("\n")}` : brief;
}
