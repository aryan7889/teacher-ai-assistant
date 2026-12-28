import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";

const db = await import("./db.ts");
const shared = globalThis as { afterBellDb?: DatabaseSync };
const file = () => path.join(process.env.DATA_DIR!, "after-bell.db");
const count = (table: string) => Number(db.one(`SELECT count(*) AS n FROM ${table}`)!.n);
const close = () => {
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
};

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  close();
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

/** The database exactly as the app made it before parents and calls existed. */
function oldDatabase() {
  const old = new DatabaseSync(file());
  old.exec(`
    CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, roll_no INTEGER NOT NULL, aliases TEXT NOT NULL);
    CREATE TABLE recordings (
      id INTEGER PRIMARY KEY, status TEXT NOT NULL, practice INTEGER NOT NULL, file_path TEXT, entries TEXT,
      teacher TEXT, unused TEXT NOT NULL DEFAULT '[]', error TEXT, created_at TEXT NOT NULL);
    CREATE TABLE notes (
      id INTEGER PRIMARY KEY, recording_id INTEGER REFERENCES recordings(id), student_id INTEGER REFERENCES students(id),
      heard_name TEXT NOT NULL, summary TEXT NOT NULL, strengths TEXT NOT NULL, improvements TEXT NOT NULL, issue_tags TEXT NOT NULL,
      quotes TEXT NOT NULL, attention REAL NOT NULL, safety REAL NOT NULL, supported REAL NOT NULL, student_sure INTEGER NOT NULL,
      text_sure INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, approved_at TEXT);
    INSERT INTO students VALUES (4, 'Kabir Khan', 4, '[]'), (8, 'Sara Nair', 8, '[]');
    INSERT INTO notes VALUES (1, NULL, 4, 'Kabir', 'My own note', '[]', '[]', '[]', '[]', 3, 0, 1, 1, 1, 'approved', '2026-12-25', '2026-12-25');
  `);
  old.close();
}

const parentOf = (student: string) => db.one("SELECT g.* FROM students s JOIN guardians g ON g.id = s.guardian_id WHERE s.name = ?", student);
const addCall = (guardian: number, status = "waiting", direction = "outgoing") =>
  Number(db.run("INSERT INTO call_jobs (guardian_id, direction, band, priority, status, created_at) VALUES (?, ?, 'next', 1, ?, 'now')", guardian, direction, status).lastInsertRowid);
const addItem = (call: number, source = 1) => db.run("INSERT INTO call_items (call_job_id, student_id, kind, source_id) VALUES (?, 4, 'feedback', ?)", call, source);

test("a new database has the class, and every student has a parent", () => {
  assert.equal(count("students"), 8);
  assert.equal(count("guardians"), 7);
  assert.equal(count("notes"), 2);
  assert.equal(count("students WHERE guardian_id IS NULL"), 0);
  assert.equal(parentOf("Sara Nair")!.id, parentOf("Dev Nair")!.id, "Sara and Dev share one parent");
  assert.notEqual(parentOf("Riya Sharma")!.id, parentOf("Riya Verma")!.id);
});

test("an older database keeps its notes and gains parents", () => {
  oldDatabase();
  assert.equal(db.one("SELECT summary FROM notes")!.summary, "My own note");
  assert.equal(count("students"), 2, "the class is not seeded again");
  assert.equal(parentOf("Kabir Khan")!.name, "Farah Khan");
});

/** Takes back step 8, to try an older database. */
function beforeLearned() {
  db.run("ALTER TABLE questions DROP COLUMN learned_id");
  db.run("ALTER TABLE questions DROP COLUMN general");
  db.run("ALTER TABLE enquiries DROP COLUMN known");
  db.run("DROP TABLE learned_answers");
}

test("a database from before institute details keeps its data and gains the tables", () => {
  const call = addCall(4);
  beforeLearned();
  db.run("DROP TABLE institute");
  db.run("DROP TABLE enquiries");
  db.run("DROP TABLE test_results");
  db.run("DROP TABLE tests");
  db.run("ALTER TABLE call_jobs DROP COLUMN call_after");
  db.run("PRAGMA user_version = 4");
  close();
  assert.equal(count("institute"), 0);
  assert.equal(count("enquiries"), 0);
  assert.equal(db.one("SELECT id FROM call_jobs")!.id, call);
  assert.equal(count("students"), 8);
  assert.throws(() => db.run("INSERT INTO institute (id, draft, updated_at) VALUES (2, '{}', 'now')"), /CHECK/);
});

test("the invented class gets marks, and any other class doesn't", () => {
  assert.equal(count("tests"), 7);
  close();
  rmSync(file());
  oldDatabase();
  assert.equal(count("tests"), 0);
});

test("a database from before call-back times keeps its calls", () => {
  const call = addCall(4);
  beforeLearned();
  db.run("ALTER TABLE call_jobs DROP COLUMN call_after");
  db.run("PRAGMA user_version = 6");
  close();
  assert.deepEqual({ ...db.one("SELECT id, call_after FROM call_jobs") }, { id: call, call_after: null });
});

test("a database from before learned answers keeps its questions and enquiries", () => {
  db.run("INSERT INTO questions (guardian_id, text, created_at) VALUES (4, 'Until when?', 'now')");
  db.run("INSERT INTO enquiries (name, phone, language, questions, created_at) VALUES ('Tara', '0000000101', 'en-IN', '[\"Hostel?\"]', 'now')");
  beforeLearned();
  db.run("PRAGMA user_version = 7");
  close();
  assert.equal(count("learned_answers"), 0);
  assert.deepEqual({ ...db.one("SELECT text, general, learned_id FROM questions") }, { text: "Until when?", general: null, learned_id: null });
  assert.deepEqual({ ...db.one("SELECT questions, known FROM enquiries") }, { questions: '["Hostel?"]', known: "{}" });
});

test("opening again changes nothing", () => {
  const before = db.all("SELECT * FROM guardians");
  close();
  assert.deepEqual(db.all("SELECT * FROM guardians"), before);
  assert.equal(count("students"), 8);
});

test("a failed migration leaves the old database as it was", () => {
  oldDatabase();
  const old = new DatabaseSync(file());
  old.exec("CREATE TABLE questions (id INTEGER)"); // Makes the last table of the step fail.
  old.close();
  assert.throws(() => count("students"), /questions already exists/);
  close();
  const after = new DatabaseSync(file());
  assert.equal(after.prepare("PRAGMA user_version").get()!.user_version, 0);
  assert.equal(after.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'guardians'").get()!.n, 0);
  assert.equal(after.prepare("SELECT summary FROM notes").get()!.summary, "My own note");
  after.close();
});

test("a parent never has two waiting calls", () => {
  const call = addCall(4);
  assert.throws(() => addCall(4), /UNIQUE/);
  addCall(1);
  addCall(4, "waiting", "incoming");
  db.run("UPDATE call_jobs SET status = 'done' WHERE id = ?", call);
  addCall(4);
});

test("a call cannot hold the same item twice", () => {
  const call = addCall(4);
  addItem(call);
  assert.throws(() => addItem(call), /UNIQUE/);
  addItem(call, 2);
});

test("unknown statuses and missing parents are refused", () => {
  assert.throws(() => addCall(4, "ringing"), /CHECK/);
  assert.throws(() => addCall(99), /FOREIGN KEY/);
});

test("a transaction inside another succeeds or fails with it", () => {
  assert.throws(() => db.transaction(() => {
    db.transaction(() => addCall(4));
    throw new Error("stop");
  }), /stop/);
  assert.equal(count("call_jobs"), 0);
  db.transaction(() => db.transaction(() => addCall(4)));
  assert.equal(count("call_jobs"), 1);
});

test("PINs are stored as salted hashes", () => {
  const stored = String(parentOf("Kabir Khan")!.pin_hash);
  assert.ok(!stored.includes("1104"));
  assert.ok(db.matchesPin("1104", stored));
  assert.ok(!db.matchesPin("1105", stored));
  assert.notEqual(db.hashPin("1104"), db.hashPin("1104"));
});
