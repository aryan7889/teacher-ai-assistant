export const issueTags = ["missed_test", "low_score", "homework", "attendance", "behaviour", "handwriting", "concept_gap", "participation", "other"] as const;
export type IssueTag = (typeof issueTags)[number];

export type Student = {
  id: number;
  name: string;
  /** 0 when it isn't known. */
  rollNo: number;
  aliases: string[];
  /** Set only for a student from another class. */
  className: string | null;
  /** Without a parent, nobody can be called. */
  hasParent: boolean;
};

/** One stretch of speech by one person, as Sarvam returns it. */
export type SpokenEntry = { speaker: string; start: number; end: number; text: string };

/** What the language model says about one student. */
export type SplitEntry = {
  studentId: number | null;
  heardName: string;
  summary: string;
  strengths: string[];
  improvements: string[];
  issueTags: IssueTag[];
  lineNumbers: number[];
};

export type Scores = { attention: number; safety: number; supported: number };

export type NoteStatus = "draft" | "teacher_only" | "approved" | "rejected";

export type NewNote = Omit<SplitEntry, "lineNumbers"> &
  Scores & {
    /** The teacher's own words, copied from the transcript and never written by a model. */
    quotes: string[];
    /** False until the spoken name points to exactly one student, or the teacher picks one. */
    studentSure: boolean;
    /** True once the teacher has edited or confirmed the wording. */
    textSure: boolean;
    status: NoteStatus;
  };

export type Note = NewNote & { id: number; recordingId: number | null; createdAt: string; approvedAt: string | null };

export type RecordingStatus = "transcribing" | "choose_speaker" | "splitting" | "ready" | "approved" | "failed";

export type Recording = {
  id: number;
  status: RecordingStatus;
  practice: boolean;
  entries: SpokenEntry[] | null;
  teacher: string | null;
  /** Lines the teacher spoke that no note uses. */
  unused: string[];
  error: string | null;
  createdAt: string;
};

/** Why a note cannot be approved yet. */
export type Reason = "student" | "other_name" | "unsupported";

export type NoteView = Note & {
  reasons: Reason[];
  /** Students the spoken name could mean. */
  candidates: number[];
  /** Other children named in the note. */
  otherNames: string[];
  /** Earlier approved notes with the same problem in the last 28 days. */
  repeats: { tag: IssueTag; times: number }[];
};

export type SpeakerSample = { speaker: string; seconds: number; sample: string };

export type RecordingView = Omit<Recording, "entries" | "teacher"> & {
  speakers: SpeakerSample[];
  students: Student[];
  notes: NoteView[];
  notMentioned: string[];
};
