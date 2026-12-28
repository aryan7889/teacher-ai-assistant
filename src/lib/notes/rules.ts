/**
 * Every decision about a note is made here, in ordinary code. Models only turn
 * speech into text and text into drafts. No network and no database.
 */
import { issueTags, type IssueTag, type NewNote, type Note, type Reason, type Scores, type SpeakerSample, type SplitEntry, type SpokenEntry, type Student } from "./types.ts";

/** Starting values from the spec. Adjust them against real recordings. */
export const SAFETY_LIMIT = 0.3;
export const SUPPORTED_LIMIT = 0.7;
export const REPEAT_DAYS = 28;

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const plain = (text: string) => words(text).join(" ");
export const contains = (text: string, phrase: string) => !!plain(phrase) && ` ${plain(text)} `.includes(` ${plain(phrase)} `);
const firstName = (student: Student) => student.name.split(" ")[0];

/** Students a spoken name could mean. A full name or alias beats a shared first name. */
export function matchName(heard: string, students: Student[]) {
  const name = plain(heard);
  if (!name) return [];
  const exact = students.filter((s) => plain(s.name) === name);
  if (exact.length) return exact;
  const [first] = name.split(" ");
  const either = students.filter((s) => [firstName(s), ...s.aliases].some((n) => plain(n) === name || plain(n) === first));
  return either;
}

/**
 * Puts the right child's name where a wrong one was written. `wrong` may include
 * names the right child shares, such as "Riya" for both Riyas; those stay.
 */
export function swapName(text: string, wrong: string[], right: Pick<Student, "name" | "aliases">) {
  const first = right.name.split(" ")[0];
  const own = [right.name, first, ...right.aliases].map(plain);
  return [...new Set(wrong)]
    .filter((name) => plain(name) && !own.includes(plain(name)))
    .sort((a, b) => b.length - a.length)
    .reduce((result, name) => {
      const pattern = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      return result.replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${pattern}(?![\\p{L}\\p{M}\\p{N}])`, "giu"), () => first);
    }, text);
}

/** The one student a name must mean. "Kabir Sethi" may be a new child, so it is not taken for Kabir Khan. */
export function certainMatch(heard: string, students: Student[]) {
  const matches = matchName(heard, students);
  const name = plain(heard);
  const [only] = matches;
  return matches.length === 1 && [only.name, firstName(only), ...only.aliases].some((n) => plain(n) === name) ? only : null;
}

/**
 * The name as it was really spoken. A model may tidy "Riya" into "Riya Sharma",
 * which would hide that the name was unclear.
 */
function spokenName(heard: string, quotes: string[]) {
  const said = quotes.join(" ");
  if (contains(said, heard)) return heard;
  const first = heard.trim().split(/\s+/)[0] ?? "";
  return contains(said, first) ? first : null;
}

export function rankSpeakers(entries: SpokenEntry[]): SpeakerSample[] {
  const all = new Map<string, SpeakerSample>();
  for (const { speaker, start, end, text } of entries) {
    const one = all.get(speaker) ?? { speaker, seconds: 0, sample: "" };
    one.seconds += Math.max(0, end - start);
    if (text.length > one.sample.length) one.sample = text;
    all.set(speaker, one);
  }
  return [...all.values()].sort((a, b) => b.seconds - a.seconds);
}

/** The chosen speaker's words, one sentence per line, so a quote covers one student. */
export function teacherLines(entries: SpokenEntry[], teacher: string) {
  return entries
    .filter((entry) => entry.speaker === teacher)
    .flatMap((entry) => entry.text.split(/(?<=[.?!।])\s+/))
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Checks the model's JSON. Throws when it cannot be trusted. */
export function parseSplit(value: unknown, students: Student[], lineCount: number): SplitEntry[] {
  const fail = (what: string): never => {
    throw new Error(`The notes came back in the wrong shape: ${what}`);
  };
  const list = (value as { entries?: unknown })?.entries;
  if (!Array.isArray(list)) return fail("no entries");
  const strings = (v: unknown, what: string) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? v.map((x: string) => x.trim()).filter(Boolean) : fail(what));
  return list.map((raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== "object") return fail("entry");
    const { student_id: id, heard_name: heard, summary, line_numbers: lines } = raw;
    if (id !== null && !students.some((s) => s.id === id)) return fail("unknown student");
    if (typeof heard !== "string") return fail("heard_name");
    if (typeof summary !== "string" || !summary.trim()) return fail("summary");
    if (!Array.isArray(lines) || !lines.length || !lines.every((n) => Number.isInteger(n) && n >= 1 && n <= lineCount)) return fail("line_numbers");
    return {
      studentId: id as number | null,
      heardName: heard.trim(),
      summary: summary.trim(),
      strengths: strings(raw.strengths, "strengths"),
      improvements: strings(raw.improvements, "improvements"),
      issueTags: strings(raw.issue_tags, "issue_tags").filter((tag): tag is IssueTag => (issueTags as readonly string[]).includes(tag)),
      lineNumbers: [...new Set(lines as number[])].sort((a, b) => a - b),
    };
  });
}

/** Settles who each entry is about, then joins entries for the same student. */
export function resolveEntries(entries: SplitEntry[], lines: string[], students: Student[]) {
  const settled: (SplitEntry & { studentSure: boolean })[] = [];
  for (const entry of entries) {
    const spoken = spokenName(entry.heardName, entry.lineNumbers.map((n) => lines[n - 1]));
    const matches = matchName(spoken ?? entry.heardName, students);
    const next = {
      ...entry,
      heardName: spoken ?? entry.heardName,
      // A shared name is never guessed. Otherwise the model's pick stays as a suggestion.
      studentId: matches.length > 1 ? null : entry.studentId,
      studentSure: spoken !== null && entry.studentId !== null && certainMatch(spoken, students)?.id === entry.studentId,
    };
    const same = next.studentSure && settled.find((e) => e.studentSure && e.studentId === next.studentId);
    if (!same) {
      settled.push(next);
      continue;
    }
    if (!contains(same.summary, next.summary)) same.summary += ` ${next.summary}`;
    same.strengths = [...new Set([...same.strengths, ...next.strengths])];
    same.improvements = [...new Set([...same.improvements, ...next.improvements])];
    same.issueTags = [...new Set([...same.issueTags, ...next.issueTags])];
    same.lineNumbers = [...new Set([...same.lineNumbers, ...next.lineNumbers])].sort((a, b) => a - b);
  }
  const used = new Set(settled.flatMap((entry) => entry.lineNumbers));
  return { entries: settled, unused: lines.filter((_, i) => !used.has(i + 1)) };
}

export const draftStatus = ({ safety }: Pick<Scores, "safety">) => (safety >= SAFETY_LIMIT ? "teacher_only" : "draft");

export function toNote({ lineNumbers, ...entry }: SplitEntry & { studentSure: boolean }, lines: string[], scores: Scores): NewNote {
  return { ...entry, ...scores, quotes: lineNumbers.map((n) => lines[n - 1]), textSure: false, status: draftStatus(scores) };
}

type Wording = Pick<Note, "studentId" | "summary" | "strengths" | "improvements">;

/** Other children named in a note. A parent may only hear about their own child. */
export function otherNames(note: Wording, students: Student[]) {
  const own = students.find((s) => s.id === note.studentId);
  const text = [note.summary, ...note.strengths, ...note.improvements].join(" . ");
  const found = students.filter((s) => s.id !== own?.id).flatMap((s) => [firstName(s), ...s.aliases].filter((name) => {
    if (!contains(text, name)) return false;
    // Riya Sharma's own first name is also Riya Verma's.
    return !own || ![firstName(own), ...own.aliases].some((mine) => plain(mine) === plain(name)) || contains(text, s.name);
  }));
  // With no student yet, the spoken name itself is not "another" child.
  return [...new Set(found)].filter((name) => own || !("heardName" in note) || !contains(String(note.heardName), name));
}

export function reviewReasons(note: Note, students: Student[]): Reason[] {
  if (note.status !== "draft") return [];
  const reasons: Reason[] = [];
  if (note.studentId === null || !note.studentSure) reasons.push("student");
  if (otherNames(note, students).length) reasons.push("other_name");
  if (note.supported < SUPPORTED_LIMIT && !note.textSure) reasons.push("unsupported");
  return reasons;
}

/** How often each of this note's problems was approved for this student in the last 28 days, not counting this note. */
export function findRepeats(note: Note, approved: Note[]) {
  const from = Date.parse(note.createdAt) - REPEAT_DAYS * 86_400_000;
  const earlier = approved.filter((n) => n.id !== note.id && n.studentId !== null && n.studentId === note.studentId && Date.parse(n.createdAt) >= from && n.createdAt <= note.createdAt);
  return note.issueTags
    .filter((tag) => tag !== "other")
    .map((tag) => ({ tag, times: earlier.filter((n) => n.issueTags.includes(tag)).length }))
    .filter(({ times }) => times > 0);
}
