/**
 * The one SQLite database: tables, migrations and the invented class.
 * No rules live here. Status names are checked by the tables themselves.
 *
 * To change a table, add a step to the end of `migrations`. Never edit a step
 * that has been merged, because it has already run on somebody's computer.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { dataFolder } from "./notes/config.ts";

export type Row = Record<string, SQLInputValue>;

const migrations: ((db: DatabaseSync) => void)[] = [notesTables, callTables, otherClasses, handledByTeacher, instituteTables];

// Next reloads modules while developing. The connection survives that, but new migrations must still run on it.
const shared = globalThis as { afterBellDb?: DatabaseSync };
let migrated: DatabaseSync | undefined;

function database() {
  if (!shared.afterBellDb) {
    mkdirSync(dataFolder(), { recursive: true });
    const db = new DatabaseSync(path.join(dataFolder(), "after-bell.db"));
    db.exec("PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    shared.afterBellDb = db;
  }
  if (migrated !== shared.afterBellDb) {
    migrate(shared.afterBellDb);
    migrated = shared.afterBellDb;
  }
  return shared.afterBellDb;
}

function migrate(db: DatabaseSync) {
  const version = () => Number(db.prepare("PRAGMA user_version").get()!.user_version);
  if (version() >= migrations.length) return;
  inTransaction(db, () => {
    // Read again: another process may have finished the job while we waited for the lock.
    for (let step = version(); step < migrations.length; step++) {
      migrations[step](db);
      db.exec(`PRAGMA user_version = ${step + 1}`);
    }
  });
}

function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * All or nothing. Inside another transaction it joins that one, so approving
 * notes and filling the call list succeed or fail together. `work` must not be async.
 */
export function transaction<T>(work: () => T): T {
  const db = database();
  return db.isTransaction ? work() : inTransaction(db, work);
}

export const all = (sql: string, ...values: SQLInputValue[]) => database().prepare(sql).all(...values) as Row[];
/** The first row, or undefined. */
export const one = (sql: string, ...values: SQLInputValue[]) => database().prepare(sql).get(...values) as Row | undefined;
export const run = (sql: string, ...values: SQLInputValue[]) => database().prepare(sql).run(...values);

/** How `guardians.pin_hash` is stored. The PIN itself is never saved. */
export function hashPin(pin: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

/** Only compares. Counting wrong tries and locking belong to the PIN login. */
export function matchesPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(scryptSync(pin, salt, 32), hash);
}

/** 1. Databases made before migrations existed already have these tables, at version 0. */
function notesTables(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, roll_no INTEGER NOT NULL, aliases TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recordings (
      id INTEGER PRIMARY KEY, status TEXT NOT NULL, practice INTEGER NOT NULL, file_path TEXT, entries TEXT,
      teacher TEXT, unused TEXT NOT NULL DEFAULT '[]', error TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY, recording_id INTEGER REFERENCES recordings(id), student_id INTEGER REFERENCES students(id),
      heard_name TEXT NOT NULL, summary TEXT NOT NULL, strengths TEXT NOT NULL, improvements TEXT NOT NULL, issue_tags TEXT NOT NULL,
      quotes TEXT NOT NULL, attention REAL NOT NULL, safety REAL NOT NULL, supported REAL NOT NULL, student_sure INTEGER NOT NULL,
      text_sure INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, approved_at TEXT);
  `);
  if (db.prepare("SELECT id FROM students LIMIT 1").get()) return;

  // An invented class, with two older notes so repeats have something to find.
  const student = db.prepare("INSERT INTO students (id, name, roll_no, aliases) VALUES (?, ?, ?, ?)");
  [
    ["Aman Gupta", "अमन"], ["Dev Nair", "देव"], ["Ishaan Rao", "ईशान"], ["Kabir Khan", "कबीर"],
    ["Neha Joshi", "नेहा"], ["Riya Sharma", "रिया"], ["Riya Verma", "रिया"], ["Sara Nair", "सारा"],
  ].forEach(([name, ...aliases], i) => student.run(i + 1, name, i + 1, JSON.stringify(aliases)));

  const note = db.prepare(`
    INSERT INTO notes (student_id, heard_name, summary, strengths, improvements, issue_tags, quotes, attention, safety, supported, student_sure, text_sure, status, created_at, approved_at)
    VALUES (?, ?, ?, '[]', ?, ?, ?, ?, 0, 1, 1, 1, 'approved', ?, ?)`);
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const list = (...items: string[]) => JSON.stringify(items);
  note.run(4, "Kabir", "Missed the unit test. Needs to prepare chapter 3.", list("Prepare chapter 3"), list("missed_test"), list("Kabir, you missed the unit test, please prepare chapter 3."), 3, daysAgo(10), daysAgo(10));
  note.run(1, "Aman", "Needs more practice in neat handwriting.", list("Practise neat handwriting"), list("handwriting"), list("Aman, please work on neat handwriting."), 1.6, daysAgo(7), daysAgo(7));
}

/** 2. Parents, school messages and calls (spec 7). */
function callTables(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE guardians (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, language TEXT NOT NULL,
      pin_hash TEXT NOT NULL, failed_pin_count INTEGER NOT NULL DEFAULT 0, locked_until TEXT);

    ALTER TABLE students ADD COLUMN guardian_id INTEGER REFERENCES guardians(id);

    CREATE TABLE school_messages (
      id INTEGER PRIMARY KEY, text TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('fee', 'extra_class', 'general')), due_at TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')), created_at TEXT NOT NULL);

    CREATE TABLE message_targets (
      message_id INTEGER NOT NULL REFERENCES school_messages(id), student_id INTEGER NOT NULL REFERENCES students(id),
      PRIMARY KEY (message_id, student_id));

    -- Ringing is 'in_call' with no answered_at yet.
    CREATE TABLE call_jobs (
      id INTEGER PRIMARY KEY, guardian_id INTEGER NOT NULL REFERENCES guardians(id),
      direction TEXT NOT NULL CHECK (direction IN ('outgoing', 'incoming')),
      band TEXT NOT NULL CHECK (band IN ('first', 'next', 'later')), priority REAL NOT NULL, earliest_at TEXT,
      status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'in_call', 'done', 'no_answer', 'needs_teacher', 'cancelled')),
      attempts INTEGER NOT NULL DEFAULT 0, session_token_hash TEXT UNIQUE,
      created_at TEXT NOT NULL, started_at TEXT, answered_at TEXT);

    -- One call per parent: the database itself refuses a second waiting one.
    CREATE UNIQUE INDEX one_waiting_call ON call_jobs (guardian_id) WHERE direction = 'outgoing' AND status = 'waiting';

    -- source_id is a note, a school message or a question, depending on kind.
    CREATE TABLE call_items (
      id INTEGER PRIMARY KEY, call_job_id INTEGER NOT NULL REFERENCES call_jobs(id), student_id INTEGER NOT NULL REFERENCES students(id),
      kind TEXT NOT NULL CHECK (kind IN ('feedback', 'message', 'answer')), source_id INTEGER NOT NULL,
      delivered INTEGER NOT NULL DEFAULT 0, UNIQUE (call_job_id, student_id, kind, source_id));

    -- One row per attempt that ended.
    CREATE TABLE call_results (
      id INTEGER PRIMARY KEY, call_job_id INTEGER NOT NULL REFERENCES call_jobs(id), transcript TEXT NOT NULL, summary TEXT NOT NULL,
      reply_type TEXT NOT NULL CHECK (reply_type IN ('agreed', 'declined', 'already_done', 'asked_question', 'upset', 'unclear')),
      needs_teacher INTEGER NOT NULL, reason TEXT, created_at TEXT NOT NULL);

    CREATE TABLE questions (
      id INTEGER PRIMARY KEY, guardian_id INTEGER NOT NULL REFERENCES guardians(id), student_id INTEGER REFERENCES students(id),
      call_job_id INTEGER REFERENCES call_jobs(id), text TEXT NOT NULL, answer TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered')), created_at TEXT NOT NULL);
  `);

  // Invented parents. Numbers starting with 0000 cannot be real, and the PINs are public on purpose.
  const parents: [name: string, phone: string, language: string, pin: string, ...children: string[]][] = [
    ["Sunita Gupta", "0000000001", "hi-IN", "1101", "Aman Gupta"],
    ["Meera Nair", "0000000002", "en-IN", "1102", "Dev Nair", "Sara Nair"],
    ["Anil Rao", "0000000003", "en-IN", "1103", "Ishaan Rao"],
    ["Farah Khan", "0000000004", "en-IN", "1104", "Kabir Khan"],
    ["Prakash Joshi", "0000000005", "hi-IN", "1105", "Neha Joshi"],
    ["Pooja Sharma", "0000000006", "en-IN", "1106", "Riya Sharma"],
    ["Rohit Verma", "0000000007", "hi-IN", "1107", "Riya Verma"],
  ];
  const parent = db.prepare("INSERT INTO guardians (name, phone, language, pin_hash) VALUES (?, ?, ?, ?)");
  const link = db.prepare("UPDATE students SET guardian_id = ? WHERE name = ? AND guardian_id IS NULL");
  for (const [name, phone, language, pin, ...children] of parents) {
    const { lastInsertRowid } = parent.run(name, phone, language, hashPin(pin));
    for (const child of children) link.run(lastInsertRowid, child);
  }
}

/** 3. Students from other classes, whom the teacher can also give feedback about. */
function otherClasses(db: DatabaseSync) {
  db.exec("ALTER TABLE students ADD COLUMN class_name TEXT");
}

/** 4. When the teacher dealt with something personally, so it stops counting as "needs you". */
function handledByTeacher(db: DatabaseSync) {
  db.exec("ALTER TABLE notes ADD COLUMN handled_at TEXT; ALTER TABLE call_jobs ADD COLUMN handled_at TEXT");
}

/** 5. What the assistant may say about the institute, and calls from people who are not parents yet. */
function instituteTables(db: DatabaseSync) {
  db.exec(`
    -- One row only: this app serves one institute. draft and approved are JSON, see InstituteDetails.
    CREATE TABLE institute (
      id INTEGER PRIMARY KEY CHECK (id = 1), draft TEXT NOT NULL, approved TEXT, updated_at TEXT NOT NULL, approved_at TEXT);

    -- Apart from call_jobs, because every row there belongs to a parent.
    CREATE TABLE enquiries (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, language TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'talking' CHECK (status IN ('talking', 'new', 'missed')), session_token_hash TEXT UNIQUE,
      transcript TEXT, summary TEXT, course TEXT, questions TEXT NOT NULL DEFAULT '[]', warning TEXT,
      created_at TEXT NOT NULL, handled_at TEXT);
  `);
}
