import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const { all, run } = await import("../db.ts");
const { countWords } = await import("../calls/brief.ts");
const institute = await import("./institute.ts");
const { boxes, MAX_BOX, MAX_WORDS, sampleDetails } = await import("./types.ts");

beforeEach(() => {
  process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "after-bell-"));
});
afterEach(() => {
  const shared = globalThis as { afterBellDb?: { close(): void } };
  shared.afterBellDb?.close();
  delete shared.afterBellDb;
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});

const at = (hour: number) => new Date(Date.UTC(2026, 11, 27, hour));
function read(over: object = {}) {
  const details = institute.readDetails({ ...sampleDetails, ...over });
  assert.ok(typeof details !== "string", String(details));
  return details;
}
const refused = (over: object, reason: RegExp) => {
  const result = institute.readDetails({ ...sampleDetails, ...over });
  assert.ok(typeof result === "string", "should be refused");
  assert.match(result, reason);
};

test("a draft is never what the assistant gets", () => {
  assert.equal(institute.getInstituteInfo(), institute.NOTHING_APPROVED);
  const saved = institute.saveDraft(read());
  assert.equal(saved.waiting, true);
  assert.equal(saved.approved, null);
  assert.equal(institute.getInstituteInfo(), institute.NOTHING_APPROVED);
});

test("approved details are given word for word, from the template", () => {
  institute.saveDraft(read());
  institute.approve(read());
  assert.equal(institute.getInstituteInfo(), [
    "Institute: Demo Coaching Centre.",
    `Timings: ${sampleDetails.timings}`,
    `Courses and batches: ${sampleDetails.courses}`,
    `Fees: ${sampleDetails.fees}`,
    `Scholarships and discounts: ${sampleDetails.scholarships}`,
    `How to join: ${sampleDetails.admission}`,
    `Never say: ${sampleDetails.neverSay}`,
  ].join("\n"));
});

test("a new edit waits, and the approved text stays in use", () => {
  institute.saveDraft(read(), at(1));
  institute.approve(read(), at(2));
  const before = institute.getInstituteInfo();
  const next = read({ fees: "Class 11 Science: 30,000 rupees a year." });
  const edited = institute.saveDraft(next, at(3));
  assert.equal(edited.waiting, true);
  assert.equal(edited.approvedAt, at(2).toISOString());
  assert.equal(institute.getInstituteInfo(), before);
  institute.approve(next, at(4));
  assert.match(institute.getInstituteInfo(), /30,000/);
  assert.doesNotMatch(institute.getInstituteInfo(), /24,000/);
});

test("switching to School also waits for approval", () => {
  institute.saveDraft(read());
  institute.approve(read());
  assert.equal(institute.saveDraft(read({ kind: "school" })).approved?.kind, "coaching");
});

test("only the text the owner read can be approved", () => {
  assert.equal(institute.approve(read()), "changed", "nothing is saved yet");
  institute.saveDraft(read({ fees: "Class 11: 99,000 rupees a year." }));
  assert.equal(institute.approve(read()), "changed");
  assert.equal(institute.getInstituteInfo(), institute.NOTHING_APPROVED);
});

test("approving twice changes nothing, and going back to the approved text leaves nothing waiting", () => {
  institute.saveDraft(read(), at(1));
  institute.approve(read(), at(2));
  const before = all("SELECT * FROM institute");
  institute.approve(read(), at(5));
  assert.deepEqual(all("SELECT * FROM institute"), before);
  institute.saveDraft(read({ name: "Another Name" }));
  assert.equal(institute.saveDraft(read()).waiting, false);
});

test("a student's name blocks approval", () => {
  for (const text of ["Kabir won our scholarship last year.", "पिछले साल कबीर को मिली।"]) {
    const details = read({ scholarships: text });
    institute.saveDraft(details);
    assert.ok(Array.isArray(institute.approve(details)), text);
    assert.equal(institute.getInstituteInfo(), institute.NOTHING_APPROVED);
  }
  run("INSERT INTO students (name, roll_no, aliases, class_name) VALUES ('Tara Sethi', 0, '[]', '8 A')");
  const details = read({ neverSay: "Do not talk about Tara." });
  institute.saveDraft(details);
  assert.deepEqual(institute.approve(details), ["Tara"]);
});

test("too much text is refused, never shortened", () => {
  const full = "x".repeat(MAX_BOX);
  assert.equal(read({ timings: full }).timings, full);
  for (const { key } of boxes) refused({ [key]: `${full}x` }, /301 characters/);

  const words = (n: number) => Array(n).fill("a").join(" ");
  const rest = { name: "A", timings: words(100), courses: words(100), fees: "1", scholarships: "", admission: "", neverSay: "" };
  // Labels count too: "Institute:", "Timings:", "Courses and batches:", "Fees:" and "Never say:" are 8 words.
  const most = MAX_WORDS - 202 - 8;
  institute.saveDraft(read({ ...rest, neverSay: words(most) }));
  institute.approve(read({ ...rest, neverSay: words(most) }));
  assert.equal(countWords(institute.getInstituteInfo()), MAX_WORDS);
  refused({ ...rest, neverSay: words(most + 1) }, /251 words/);
});

test("required boxes depend on the kind", () => {
  refused({ name: " " }, /Institute/);
  refused({ courses: "", fees: "\n" }, /Courses and batches” and “Fees/);
  refused({ kind: "school", name: "" }, /Institute/);
  read({ kind: "school", timings: "", courses: "", fees: "", scholarships: "", admission: "", neverSay: "" });
  for (const kind of ["hospital", "toString", null, undefined]) refused({ kind }, /School or Coaching/);
  refused({ fees: 24000 }, /Fees/);
  assert.equal(typeof institute.readDetails(null), "string");
});

test("empty boxes are left out, and lines stay apart", () => {
  const details = read({ timings: "", scholarships: "  ", fees: "Class 11: 24,000 rupees\r\n\n  Class 12:   28,000 rupees", neverSay: "Ranks.\nSeats" });
  institute.saveDraft(details);
  institute.approve(details);
  const info = institute.getInstituteInfo();
  assert.doesNotMatch(info, /Timings|Scholarships/);
  assert.match(info, /^Fees: Class 11: 24,000 rupees; Class 12: 28,000 rupees\.$/m);
  assert.match(info, /^Never say: Ranks\. Seats\.$/m);
});
