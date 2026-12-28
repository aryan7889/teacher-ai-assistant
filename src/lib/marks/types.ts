/** Class tests, shared by the screens and the server. Every sum is done here, never by a model. */
export type TestKind = "chapter" | "full";
export type Part = { chapter: string; max: number };
export type TestInput = {
  name: string;
  subject: string;
  kind: TestKind;
  /** A date in India, like 2027-01-04. */
  heldOn: string;
  /** Like 15:00. */
  startsAt: string | null;
  parts: Part[];
  /** marks: one number for each part, or null when absent. A student who isn't listed has no marks entered. */
  results: { studentId: number; marks: number[] | null }[];
};
export type ClassTest = TestInput & { id: number };

export type TakenPart = Part & { marks: number; /** The same chapter in the test before. */ before: (Part & { marks: number; testName: string }) | null };
export type TakenTest = {
  test: ClassTest;
  /** Null when absent. */
  score: { marks: number; max: number; percent: number; parts: TakenPart[]; /** The test before in the same subject. */ before: { testName: string; percent: number } | null } | null;
};

export const kindNames: Record<TestKind, string> = { chapter: "Chapter test", full: "Full syllabus test" };
export const MAX_PARTS = 12;
export const MAX_TEXT = 60;
export const MAX_MARKS = 500;

/** The words that separate the two texts a call gets. */
export const RECORD_TITLE = "Test record, only for questions about tests:";
export const COMING = "coming test";

export const today = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** Without a time, the middle of the day, so that the date is right in every zone near India. */
export const heldAt = ({ heldOn, startsAt }: Pick<TestInput, "heldOn" | "startsAt">) => new Date(`${heldOn}T${startsAt ?? "12:00"}:00+05:30`).toISOString();
export const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
export const percent = (marks: number, max: number) => Math.round((marks * 100) / max);
/** "up from 60 percent", in the same words on the screen and in a call. */
export const change = (now: number, before: number) => (now === before ? "the same as" : now > before ? "up from" : "down from");
