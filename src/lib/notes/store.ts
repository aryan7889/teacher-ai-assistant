/** Reads and writes students, recordings and notes. The tables themselves are in `src/lib/db.ts`. */
import type { SQLInputValue } from "node:sqlite";
import { all, run, type Row } from "../db.ts";
import type { NewNote, Note, Recording, Student } from "./types.ts";

const list = (value: SQLInputValue) => JSON.parse(String(value)) as string[];

const toStudent = (r: Row): Student => ({ id: Number(r.id), name: String(r.name), rollNo: Number(r.roll_no), aliases: list(r.aliases), className: r.class_name as string | null, hasParent: r.guardian_id !== null });
const toRecording = (r: Row): Recording => ({
  id: Number(r.id),
  status: r.status as Recording["status"],
  practice: !!r.practice,
  entries: r.entries ? JSON.parse(String(r.entries)) : null,
  teacher: r.teacher as string | null,
  unused: list(r.unused),
  error: r.error as string | null,
  createdAt: String(r.created_at),
});
const toNote = (r: Row): Note => ({
  id: Number(r.id),
  recordingId: r.recording_id as number | null,
  studentId: r.student_id as number | null,
  heardName: String(r.heard_name),
  summary: String(r.summary),
  strengths: list(r.strengths),
  improvements: list(r.improvements),
  issueTags: list(r.issue_tags) as Note["issueTags"],
  quotes: list(r.quotes),
  attention: Number(r.attention),
  safety: Number(r.safety),
  supported: Number(r.supported),
  studentSure: !!r.student_sure,
  textSure: !!r.text_sure,
  status: r.status as Note["status"],
  createdAt: String(r.created_at),
  approvedAt: r.approved_at as string | null,
});

export const listStudents = () => all("SELECT * FROM students ORDER BY class_name IS NOT NULL, roll_no = 0, roll_no, name").map(toStudent);

export function addStudent(name: string, className: string | null, aliases: string[]) {
  return Number(run("INSERT INTO students (name, roll_no, aliases, class_name) VALUES (?, 0, ?, ?)", name, JSON.stringify(aliases), className).lastInsertRowid);
}

export const listRecordings = () => all("SELECT * FROM recordings ORDER BY id DESC").map(toRecording);
export const getRecording = (id: number) => all("SELECT * FROM recordings WHERE id = ?", id).map(toRecording)[0];
export const getAudioPath = (id: number) => (all("SELECT file_path FROM recordings WHERE id = ?", id)[0]?.file_path ?? null) as string | null;

export function addRecording(practice: boolean) {
  const { lastInsertRowid } = run("INSERT INTO recordings (status, practice, created_at) VALUES ('transcribing', ?, ?)", Number(practice), new Date().toISOString());
  return Number(lastInsertRowid);
}

export function updateRecording(id: number, change: Partial<Pick<Recording, "status" | "entries" | "teacher" | "unused" | "error">> & { filePath?: string | null }) {
  const columns: Row = {};
  for (const [key, value] of Object.entries(change)) {
    columns[key === "filePath" ? "file_path" : key] = Array.isArray(value) ? JSON.stringify(value) : value;
  }
  const names = Object.keys(columns);
  run(`UPDATE recordings SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`, ...Object.values(columns), id);
}

export const listNotes = (recordingId: number) => all("SELECT * FROM notes WHERE recording_id = ? ORDER BY id", recordingId).map(toNote);
export const listApproved = () => all("SELECT * FROM notes WHERE status = 'approved' ORDER BY created_at DESC, id DESC").map(toNote);
export const listPersonal = () => all("SELECT * FROM notes WHERE status = 'teacher_only' ORDER BY created_at DESC, id DESC").map((row) => ({ ...toNote(row), handledAt: row.handled_at as string | null }));
export const getNote = (id: number) => all("SELECT * FROM notes WHERE id = ?", id).map(toNote)[0];

export function addNote(recordingId: number | null, note: NewNote, createdAt = new Date().toISOString()) {
  run(
    `INSERT INTO notes (recording_id, student_id, heard_name, summary, strengths, improvements, issue_tags, quotes, attention, safety, supported, student_sure, text_sure, status, created_at, approved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    recordingId, note.studentId, note.heardName, note.summary, JSON.stringify(note.strengths), JSON.stringify(note.improvements), JSON.stringify(note.issueTags),
    JSON.stringify(note.quotes), note.attention, note.safety, note.supported, Number(note.studentSure), Number(note.textSure), note.status, createdAt,
    note.status === "approved" ? createdAt : null,
  );
}

export function saveNote(note: Note) {
  run(
    `UPDATE notes SET student_id = ?, summary = ?, strengths = ?, improvements = ?, attention = ?, safety = ?, supported = ?, student_sure = ?, text_sure = ?, status = ?, approved_at = ?, quotes = ?, issue_tags = ? WHERE id = ?`,
    note.studentId, note.summary, JSON.stringify(note.strengths), JSON.stringify(note.improvements), note.attention, note.safety, note.supported,
    Number(note.studentSure), Number(note.textSure), note.status, note.approvedAt, JSON.stringify(note.quotes), JSON.stringify(note.issueTags), note.id,
  );
}

export const clearNotes = (recordingId: number) => run("DELETE FROM notes WHERE recording_id = ?", recordingId);
