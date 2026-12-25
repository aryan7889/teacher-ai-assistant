import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const folder = mkdtempSync(path.join(tmpdir(), "after-bell-"));
Object.assign(process.env, { DATA_DIR: folder, MOCK_MODE: "true", PRACTICE_DELAY_MS: "0" });
const rules = await import("./rules.ts");
const pipeline = await import("./pipeline.ts");
const store = await import("./store.ts");
const practice = await import("./practice.ts");
after(() => {
  (globalThis as { afterBellDb?: { close(): void } }).afterBellDb?.close();
  rmSync(folder, { recursive: true, force: true });
});

const students = store.listStudents();
const id = (name: string) => students.find((s) => s.name === name)!.id;
const entry = (over: object) => ({ student_id: id("Kabir Khan"), heard_name: "Kabir", summary: "Forgot the test.", strengths: [], improvements: [], issue_tags: [], line_numbers: [1], ...over });
const resolve = (lines: string[], ...raw: object[]) => rules.resolveEntries(rules.parseSplit({ entries: raw }, students, lines.length), lines, students);

async function record() {
  const rec = await pipeline.createRecording(new Uint8Array([1]), "audio/webm");
  await pipeline.process(rec);
  assert.equal(pipeline.view(rec)!.status, "choose_speaker");
  assert.equal(pipeline.view(rec)!.speakers[0].speaker, "0", "the one who talks most comes first");
  assert.ok(pipeline.chooseTeacher(rec, "0"));
  await pipeline.process(rec);
  return rec;
}
const noteFor = (rec: number, heard: string) => pipeline.view(rec)!.notes.find((n) => n.heardName === heard)!;

test("the practice class becomes one note per student", async () => {
  const rec = await record();
  const v = pipeline.view(rec)!;
  assert.equal(v.status, "ready");
  assert.deepEqual(v.notes.map((n) => n.heardName), ["Riya", "Kabir", "Aman", "Sara", "Dev", "Neha"]);
  assert.deepEqual(v.notMentioned, ["Ishaan Rao"]);
  assert.deepEqual(v.unused, ["Settle down, everyone.", "I have your feedback."]);
  assert.ok(!JSON.stringify(v.notes).includes("may I sit"), "other voices are left out");
  assert.match(noteFor(rec, "Riya").summary, /18 out of 20/);
  assert.deepEqual(noteFor(rec, "Kabir").repeats, [{ tag: "missed_test", times: 1 }]);
  assert.deepEqual(noteFor(rec, "Aman").repeats, [{ tag: "handwriting", times: 1 }]);
});

test("a shared first name blocks approval until the teacher picks", async () => {
  const rec = await record();
  const riya = noteFor(rec, "Riya");
  assert.deepEqual(riya.reasons, ["student"]);
  assert.deepEqual(riya.candidates, [id("Riya Sharma"), id("Riya Verma")]);
  assert.equal(pipeline.approveClear(rec), 4);
  assert.equal(noteFor(rec, "Riya").status, "draft");
  assert.equal(pipeline.view(rec)!.status, "ready");
  await pipeline.changeNote(riya.id, { studentId: id("Riya Sharma") });
  assert.equal(pipeline.approveClear(rec), 1);
  assert.equal(pipeline.view(rec)!.status, "approved");
});

test("approving twice changes nothing, and approved notes are locked", async () => {
  const rec = await record();
  pipeline.approveClear(rec);
  const before = store.listApproved().length;
  assert.equal(pipeline.approveClear(rec), 0);
  assert.equal(store.listApproved().length, before);
  assert.equal(await pipeline.changeNote(noteFor(rec, "Dev").id, { summary: "Changed" }), "locked");
  assert.equal(noteFor(rec, "Dev").summary, "Excellent work this week.");
});

test("a safety concern stays with the teacher, whatever is edited", async () => {
  const rec = await record();
  const neha = noteFor(rec, "Neha");
  assert.equal(neha.status, "teacher_only");
  await pipeline.changeNote(neha.id, { summary: "Great week." });
  assert.equal(noteFor(rec, "Neha").status, "teacher_only");
  await pipeline.changeNote(neha.id, { removed: true });
  await pipeline.changeNote(neha.id, { removed: false });
  assert.equal(noteFor(rec, "Neha").status, "teacher_only");
  pipeline.approveClear(rec);
  assert.ok(!store.listApproved().some((n) => n.studentId === id("Neha Joshi")));
  const dev = noteFor(await record(), "Dev");
  await pipeline.changeNote(dev.id, { summary: "Someone is hurting him." });
  assert.equal(store.getNote(dev.id).status, "teacher_only");
});

test("another child's name must be removed before approval", async () => {
  const rec = await record();
  const sara = noteFor(rec, "Sara");
  await pipeline.changeNote(sara.id, { summary: "Talks to Kabir during fractions." });
  assert.deepEqual(noteFor(rec, "Sara").reasons, ["other_name"]);
  await pipeline.changeNote(sara.id, { textSure: true });
  assert.deepEqual(noteFor(rec, "Sara").reasons, ["other_name"], "confirming is not enough");
  await pipeline.changeNote(sara.id, { summary: "Needs more practice in fractions." });
  assert.deepEqual(noteFor(rec, "Sara").reasons, []);
});

test("a note can name its own student, and ordinary words are not names", () => {
  const note = (studentId: number, summary: string) => ({ studentId, summary, strengths: [], improvements: [] });
  assert.deepEqual(rules.otherNames(note(id("Riya Sharma"), "Riya did well."), students), []);
  assert.deepEqual(rules.otherNames(note(id("Riya Sharma"), "Sat with Riya Verma."), students), ["Riya"]);
  assert.deepEqual(rules.otherNames(note(id("Kabir Khan"), "Good development this week."), students), []);
  assert.deepEqual(rules.otherNames(note(id("Kabir Khan"), "अमन के साथ बैठा।"), students), ["अमन"]);
});

test("a model that completes or guesses a name is caught", () => {
  const tidied = resolve(["Riya, very good."], entry({ student_id: id("Riya Sharma"), heard_name: "Riya Sharma" })).entries[0];
  assert.equal(tidied.studentId, null);
  assert.equal(tidied.heardName, "Riya");
  assert.equal(resolve(["Riya Sharma, very good."], entry({ student_id: id("Riya Sharma"), heard_name: "Riya Sharma" })).entries[0].studentSure, true);
  assert.equal(resolve(["Kabir, revise."], entry({ student_id: id("Aman Gupta") })).entries[0].studentSure, false);
  assert.equal(resolve(["He forgot the test."], entry({})).entries[0].studentSure, false, "the name was never said");
  assert.equal(resolve(["कबीर, चैप्टर 4 पढ़ो।"], entry({ heard_name: "कबीर" })).entries[0].studentSure, true);
});

test("two entries for one student are joined, unclear ones are not", () => {
  const lines = ["Kabir, you forgot the test.", "Kabir, sit properly.", "Riya, good.", "Riya, revise."];
  const riya = { student_id: null, heard_name: "Riya" };
  const { entries } = resolve(lines, entry({}), entry({ summary: "Sit properly.", line_numbers: [2] }), entry({ ...riya, line_numbers: [3] }), entry({ ...riya, line_numbers: [4] }));
  assert.equal(entries.length, 3);
  assert.deepEqual(entries[0].lineNumbers, [1, 2]);
  assert.equal(entries[0].summary, "Forgot the test. Sit properly.");
});

test("broken model output is refused", () => {
  for (const bad of [null, {}, { entries: [entry({ student_id: 99 })] }, { entries: [entry({ line_numbers: [2] })] }, { entries: [entry({ line_numbers: [] })] }, { entries: [entry({ summary: "" })] }]) {
    assert.throws(() => rules.parseSplit(bad, students, 1));
  }
});

test("an unsupported note needs the teacher", async () => {
  const rec = await record();
  const dev = store.getNote(noteFor(rec, "Dev").id);
  store.saveNote({ ...dev, supported: 0.5 });
  assert.deepEqual(noteFor(rec, "Dev").reasons, ["unsupported"]);
  await pipeline.changeNote(dev.id, { textSure: true });
  assert.deepEqual(noteFor(rec, "Dev").reasons, []);
});

test("sentences become separate lines, and decimals stay whole", () => {
  assert.deepEqual(rules.teacherLines([{ speaker: "0", start: 0, end: 1, text: "Kabir got 9.5 marks. Aman, good! कबीर पढ़ो। ठीक है" }], "0"), ["Kabir got 9.5 marks.", "Aman, good!", "कबीर पढ़ो।", "ठीक है"]);
});

test("the practice samples point at the right students", async () => {
  const { entries } = await practice.split(["Dev, excellent work this week.", "Kabir, you forgot the test again, please revise chapter 4."]);
  assert.deepEqual(entries.map((e) => [e.student_id, e.line_numbers]), [[id("Kabir Khan"), [2]], [id("Dev Nair"), [1]]]);
});
