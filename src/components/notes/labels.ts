import type { IssueTag, NoteView } from "@/lib/notes/types";

const tagLabels: Record<IssueTag, string> = {
  missed_test: "Missed test",
  low_score: "Low score",
  homework: "Homework",
  attendance: "Attendance",
  behaviour: "Behaviour",
  handwriting: "Handwriting",
  concept_gap: "Needs practice",
  participation: "Participation",
  other: "Other",
};

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

export const tagLabel = (tag: IssueTag, repeats: NoteView["repeats"] = []) => {
  const times = repeats.find((r) => r.tag === tag)?.times;
  return times ? `${tagLabels[tag]}, ${ordinal(times + 1)} time in 4 weeks` : tagLabels[tag];
};

/** The zone is fixed so the server and the browser print the same day. */
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
