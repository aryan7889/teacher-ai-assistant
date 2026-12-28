import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { all, one, run } = await import("../db.ts");
const { countWords } = await import("../calls/brief.ts");
const queue = await import("../calls/queue.ts");
const { listStudents } = await import("../notes/store.ts");
const { mockScript } = await import("../voice/client/mock.ts");
const { getCallFacts, MAX_RECORD_WORDS } = await import("./facts.ts");
const marks = await import("./marks.ts");
const { percent, RECORD_TITLE } = await import("./types.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const now = new Date("2027-01-10T06:00:00Z");
const AMAN = 1, DEV = 2, KABIR = 4, SARA = 8;
const input = (over: object = {}) => ({
  name: "Unit Test 1", subject: "Maths", kind: "chapter", heldOn: "2027-01-04", startsAt: null, parts: [{ chapter: "Circles", max: 20 }, { chapter: "Probability", max: 30 }],
  results: [{ studentId: AMAN, marks: [12, 18] }], ...over,
});
function save(over: object = {}) {
  const read = marks.readTest(input(over), now);
  assert.ok(typeof read !== "string", String(read));
  return marks.saveTest(read)!;
}
const refused = (over: object, reason: RegExp) => assert.match(String(marks.readTest(input(over), now)), reason);
const record = (id: number) => marks.getRecord(listStudents().find((s) => s.id === id)!, now);
const empty = () => run("DELETE FROM tests");
let calls = 0;
const facts = (student: number) => getCallFacts(queue.openIncomingCall(Number(one("SELECT guardian_id FROM students WHERE id = ?", student)!.guardian_id), `t${++calls}`, now), now);

test("a test that isn't complete is refused", () => {
  refused({ name: " " }, /Name the test/);
  refused({ kind: "toString" }, /Chapter test or Full/);
  refused({ heldOn: "2027-02-30" }, /date/);
  refused({ startsAt: "25:00" }, /time/);
  refused({ parts: [] }, /chapters/);
  refused({ parts: [{ chapter: "Circles", max: 0 }] }, /full marks/);
  refused({ parts: [{ chapter: "Circles", max: 5 }, { chapter: "circles ", max: 5 }] }, /twice/);
  refused({ name: "Retest for Kabir" }, /take out the name Kabir/);
  assert.equal(typeof marks.readTest(null), "string");
});

test("marks that can't be right are refused", () => {
  for (const wrong of [[21, 1], [-1, 1], [1], [1, 2, 3], ["12", 18], [1, NaN], [1.25, 1]]) refused({ results: [{ studentId: AMAN, marks: wrong }] }, /marks of Aman Gupta/);
  refused({ results: [{ studentId: 999, marks: [1, 1] }] }, /list of students/);
  refused({ results: [{ studentId: AMAN, marks: null }, { studentId: AMAN, marks: [1, 1] }] }, /list of students/);
  refused({ heldOn: "2027-01-11" }, /still to come/);
  save({ results: [{ studentId: AMAN, marks: [0, 29.5] }] });
});

test("the change is measured against the test before in the same subject, and per chapter", () => {
  empty();
  save({ heldOn: "2027-01-01", results: [{ studentId: AMAN, marks: [10, 15] }] });
  save({ name: "Science Test", subject: "Science", heldOn: "2027-01-02", parts: [{ chapter: "Circles", max: 10 }], results: [{ studentId: AMAN, marks: [1] }] });
  save({ name: "Unit Test 2", heldOn: "2027-01-03", results: [{ studentId: AMAN, marks: null }] });
  save({ name: "Half Yearly", kind: "full", heldOn: "2027-01-05", parts: [{ chapter: "circles", max: 40 }, { chapter: "Algebra", max: 10 }], results: [{ studentId: AMAN, marks: [30, 5] }] });
  const [latest, absent] = record(AMAN).taken;
  assert.deepEqual([latest.score!.marks, latest.score!.max, latest.score!.percent, latest.score!.before], [35, 50, 70, { testName: "Unit Test 1", percent: 50 }]);
  assert.deepEqual(latest.score!.parts.map((p) => p.before && [p.before.marks, p.before.max, p.before.testName]), [[10, 20, "Unit Test 1"], null]);
  assert.equal(absent.score, null);
  assert.match(facts(AMAN), /Half Yearly.*full syllabus test on circles, Algebra: 35 out of 50, 70 percent, up from 50 percent in Unit Test 1\. By chapter: circles 30 out of 40, up from 10 out of 20 in Unit Test 1; Algebra 5 out of 10\. To practise most: Algebra\./);
  assert.equal(facts(AMAN).match(/To practise most/g)!.length, 1, "only for the latest test of a subject");
  assert.match(facts(AMAN), /Unit Test 2.*absent, so there are no marks/);
});

test("a half percent rounds up", () => {
  assert.deepEqual([percent(23, 40), percent(31, 40), percent(0, 40), percent(40, 40)], [58, 78, 0, 100]);
});

test("coming, unmarked and marked tests are kept apart", () => {
  empty();
  save({ name: "Today", heldOn: "2027-01-10", startsAt: "15:00", results: [] });
  save({ name: "Old", results: [] });
  save({ name: "Somebody else" });
  const { taken, coming, unmarked } = record(KABIR);
  assert.deepEqual([taken.length, coming.map((t) => t.name), unmarked.map((t) => t.name)], [0, ["Today"], ["Old"]]);
  assert.match(facts(KABIR), /coming test, Maths, Today, Sunday,? 10 January at 3:00 pm, chapter test on Circles, Probability\./);
  assert.match(facts(KABIR), /Old,.*marks are not ready yet/);
});

test("a parent's call has all their children's marks and nobody else's", () => {
  const text = facts(SARA);
  assert.match(text, /Sara Nair, Maths/);
  assert.match(text, /Dev Nair, Maths/);
  assert.doesNotMatch(text, /Aman|Kabir|Riya|Neha|Ishaan/);
  assert.ok(countWords(text.split(RECORD_TITLE)[1]) <= MAX_RECORD_WORDS);
  assert.match(text, /Pre-Board/, "old tests make room, not coming ones");
  assert.ok(record(DEV).taken.length > 2);
});

test("changing a test replaces its marks, and deleting it removes them", () => {
  empty();
  const saved = save();
  const read = marks.readTest(input({ results: [{ studentId: KABIR, marks: [1, 2] }] }), now);
  assert.ok(typeof read !== "string");
  assert.deepEqual(marks.saveTest(read, saved.id)!.results, [{ studentId: KABIR, marks: [1, 2] }]);
  assert.equal(record(AMAN).taken.length, 0);
  assert.equal(marks.saveTest(read, 999), null);
  assert.equal(marks.deleteTest(saved.id), true);
  assert.equal(marks.deleteTest(saved.id), false);
  assert.equal(all("SELECT * FROM test_results").length, 0);
});

test("the practice call reads out the last test only when asked", () => {
  const variables = { guardian_name: "Sunita Gupta", call_brief: facts(AMAN), institute_name: "", institute_info: "" };
  for (const incoming of [true, false]) {
    const script = mockScript(variables, incoming);
    const at = script.findIndex(([, text]) => text === "How was the last test?");
    assert.match(script[at + 1][1], /^Aman Gupta, Science, Unit Test 2/);
    assert.equal(script.filter(([, text]) => text.includes(RECORD_TITLE) || /coming test/.test(text)).length, 0);
  }
});
