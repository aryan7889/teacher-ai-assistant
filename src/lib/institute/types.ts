/** Shared by the setup screen and the server. */
export type InstituteKind = "school" | "coaching";
export type InstituteDetails = {
  kind: InstituteKind;
  name: string;
  timings: string;
  /** Courses and batches. */
  courses: string;
  /** Typed only, because speech recognition can mishear a number. */
  fees: string;
  scholarships: string;
  /** How to join. */
  admission: string;
  neverSay: string;
};
export type Box = Exclude<keyof InstituteDetails, "kind">;

/** What the setup screen shows. */
export type Institute = {
  /** The latest saved text. Calls never use it. */
  draft: InstituteDetails | null;
  /** The only text calls may use. */
  approved: InstituteDetails | null;
  approvedAt: string | null;
  /** The draft differs from what calls use. */
  waiting: boolean;
};

export const MAX_BOX = 300;
/** For the whole text the assistant gets, with its labels. */
export const MAX_WORDS = 250;

export const kindLabels: Record<InstituteKind, string> = { school: "School", coaching: "Coaching" };

/** In the order the assistant gets them. */
export const boxes: { key: Box; label: string }[] = [
  { key: "name", label: "Institute" },
  { key: "timings", label: "Timings" },
  { key: "courses", label: "Courses and batches" },
  { key: "fees", label: "Fees" },
  { key: "scholarships", label: "Scholarships and discounts" },
  { key: "admission", label: "How to join" },
  { key: "neverSay", label: "Never say" },
];
export const required: Record<InstituteKind, Box[]> = { school: ["name"], coaching: ["name", "courses", "fees"] };

/** Invented, for practice mode. */
export const sampleDetails: InstituteDetails = {
  kind: "coaching",
  name: "Demo Coaching Centre",
  timings: "Open Monday to Saturday, 2 pm to 8 pm. Closed on Sunday.",
  courses: "Class 11 Science, Monday to Friday, 4 pm to 6 pm. Class 12 Science, Monday to Friday, 6 pm to 8 pm.",
  fees: "Class 11 Science: 24,000 rupees a year. Class 12 Science: 28,000 rupees a year.",
  scholarships: "A 10 percent scholarship for students who scored 90 percent or more in their last final exam. The office checks the marksheet.",
  admission: "Visit the office with the last marksheet for a free trial class.",
  neverSay: "Do not promise a rank or a seat. Do not compare us with others.",
};
