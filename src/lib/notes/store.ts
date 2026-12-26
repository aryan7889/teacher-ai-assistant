import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { dataFolder } from "./config.ts";
import type { NewNote, Note, Recording, Student } from "./types.ts";

type Row = Record<string, SQLInputValue>;

const schema = `
  CREATE TABLE IF NOT EXISTS students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, roll_no INTEGER NOT NULL, aliases TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS recordings (
    id INTEGER PRIMARY KEY, status TEXT NOT NULL, practice INTEGER NOT NULL, file_path TEXT, entries TEXT,
    teacher TEXT, unused TEXT NOT NULL DEFAULT '[]', error TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY, recording_id INTEGER REFERENCES recordings(id), student_id INTEGER REFERENCES students(id),
    heard_name TEXT NOT NULL, summary TEXT NOT NULL, strengths TEXT NOT NULL, improvements TEXT NOT NULL, issue_tags TEXT NOT NULL,
    quotes TEXT NOT NULL, attention REAL NOT NULL, safety REAL NOT NULL, supported REAL NOT NULL, student_sure INTEGER NOT NULL,
    text_sure INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, approved_at TEXT);
`;

function open() {
  mkdirSync(dataFolder(), { recursive: true });
  const db = new DatabaseSync(path.join(dataFolder(), "after-bell.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec(schema);
  return db;
}

// Next reloads modules while developing; the connection should survive that.
const shared = globalThis as { afterBellDb?: DatabaseSync };
function database() {
  if (!shared.afterBellDb) {
    shared.afterBellDb = open();
    transaction(seed);
  }
  return shared.afterBellDb;
}

export function transaction<T>(work: () => T): T {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const all = (sql: string, ...values: SQLInputValue[]) => database().prepare(sql).all(...values) as Row[];
const run = (sql: string, ...values: SQLInputValue[]) => database().prepare(sql).run(...values);
const list = (value: SQLInputValue) => JSON.parse(String(value)) as string[];

const toStudent = (r: Row): Student => ({ id: Number(r.id), name: String(r.name), rollNo: Number(r.roll_no), aliases: list(r.aliases) });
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

export const listStudents = () => all("SELECT * FROM students ORDER BY roll_no").map(toStudent);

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
export const listPersonal = () => all("SELECT * FROM notes WHERE status = 'teacher_only' ORDER BY created_at DESC, id DESC").map(toNote);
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
    `UPDATE notes SET student_id = ?, summary = ?, strengths = ?, improvements = ?, attention = ?, safety = ?, supported = ?, student_sure = ?, text_sure = ?, status = ?, approved_at = ? WHERE id = ?`,
    note.studentId, note.summary, JSON.stringify(note.strengths), JSON.stringify(note.improvements), note.attention, note.safety, note.supported,
    Number(note.studentSure), Number(note.textSure), note.status, note.approvedAt, note.id,
  );
}

export const clearNotes = (recordingId: number) => run("DELETE FROM notes WHERE recording_id = ?", recordingId);

/** An invented class, with two older notes so repeats have something to find. */
function seed() {
  if (all("SELECT id FROM students LIMIT 1").length) return;
  const names: [string, ...string[]][] = [
    ["Aman Gupta", "अमन"], ["Dev Nair", "देव"], ["Ishaan Rao", "ईशान"], ["Kabir Khan", "कबीर"],
    ["Neha Joshi", "नेहा"], ["Riya Sharma", "रिया"], ["Riya Verma", "रिया"], ["Sara Nair", "सारा"],
  ];
  names.forEach(([name, ...aliases], i) => run("INSERT INTO students (id, name, roll_no, aliases) VALUES (?, ?, ?, ?)", i + 1, name, i + 1, JSON.stringify(aliases)));
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const older = { strengths: [], safety: 0, supported: 1, studentSure: true, textSure: true, status: "approved" } as const;
  addNote(null, { ...older, strengths: [], studentId: 4, heardName: "Kabir", summary: "Missed the unit test. Needs to prepare chapter 3.", improvements: ["Prepare chapter 3"], issueTags: ["missed_test"], quotes: ["Kabir, you missed the unit test, please prepare chapter 3."], attention: 3 }, daysAgo(10));
  addNote(null, { ...older, strengths: [], studentId: 1, heardName: "Aman", summary: "Needs more practice in neat handwriting.", improvements: ["Practise neat handwriting"], issueTags: ["handwriting"], quotes: ["Aman, please work on neat handwriting."], attention: 1.6 }, daysAgo(7));
}
