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
  /** Past results, as the owner wrote them. Numbers and years are never worked out. */
  results: string;
  teachers: string;
  achievements: string;
  /** Batch size, doubts, study material, transport and whatever else families ask. */
  other: string;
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

export const MAX_BOX = 500;
/** For the whole text the assistant gets, with its labels. */
export const MAX_WORDS = 600;

export const kindLabels: Record<InstituteKind, string> = { school: "School", coaching: "Coaching" };

/** In the order the assistant gets them. */
export const boxes: { key: Box; label: string }[] = [
  { key: "name", label: "Institute" },
  { key: "timings", label: "Timings" },
  { key: "courses", label: "Courses and batches" },
  { key: "fees", label: "Fees" },
  { key: "scholarships", label: "Scholarships and discounts" },
  { key: "admission", label: "How to join" },
  { key: "results", label: "Past results" },
  { key: "teachers", label: "Teachers" },
  { key: "achievements", label: "Achievements" },
  { key: "other", label: "Other common questions" },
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
  results: "In 2026, 42 of our 50 Class 12 students scored above 75 percent, and 9 scored above 90 percent. In 2025, 36 of 48 scored above 75 percent. The highest score in 2026 was 97 percent.",
  teachers: "Mr. Vikram Sethi teaches Physics. He is from Pune, and has an MSc in Physics and 14 years of experience. Ms. Lata Menon teaches Chemistry. She is from Kochi, and has an MSc, a BEd and 11 years of experience. Mr. Arjun Pillai teaches Maths. He is from Jaipur, and has an MSc in Maths and 9 years of experience. All three teach here full time.",
  achievements: "Open since 2012. Three students reached the state science olympiad final in 2026. Mr. Sethi won the district teacher award in 2024.",
  other: "At most 25 students in a batch. Doubt classes every Saturday, 2 pm to 4 pm. A chapter test every two weeks and a full syllabus test every three months. Parents get the marks of every test. Study material is included in the fee. There is no hostel or transport.",
  neverSay: "Do not promise a rank or a seat. Do not compare us with others.",
};
