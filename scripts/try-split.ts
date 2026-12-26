/**
 * Phase 0, test 1: does a real recording become the right notes?
 *
 *   node scripts/try-split.ts path/to/recording.webm
 *
 * Runs the app's own pipeline against the real Sarvam, so it SPENDS CREDITS.
 * It uses a throwaway database and never touches the app's `data` folder.
 * Sarvam's replies are saved in data/phase-0/, which Git ignores.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { NoteView } from "../src/lib/notes/types.ts";

const SCRIPT = `Riya Sharma, very good, 18 out of 20. Kabir, you forgot the test again, please revise chapter 4.
Aman, good effort, but improve your handwriting. Sara, you need more practice in fractions.
Dev, excellent work this week.`;

const types: Record<string, string> = { ".webm": "audio/webm", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "audio/mp4" };

/** What each note must keep from the script. The names are in the invented class in store.ts. */
const expected: { name: string; says: RegExp[]; tag?: string; band: string }[] = [
  { name: "Riya Sharma", says: [/\b(18|eighteen)\b/i, /\b(20|twenty)\b/i], band: "later" },
  { name: "Kabir Khan", says: [/chapter\s*(4|four)\b/i], tag: "missed_test", band: "first" },
  { name: "Aman Gupta", says: [/hand\s?writing/i], tag: "handwriting", band: "" },
  { name: "Sara Nair", says: [/fraction/i], band: "" },
  { name: "Dev Nair", says: [/excellent|great|very good/i], band: "later" },
];

const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const file = process.argv[2];
if (!file) stop(`Give the recording to test:\n  node scripts/try-split.ts recording.webm\n\nRead this aloud when you record:\n\n${SCRIPT}`);
if (!existsSync(file)) stop(`There is no file at ${file}`);
const type = types[path.extname(file).toLowerCase()];
if (!type) stop(`Use a ${Object.keys(types).join(", ")} file. The app's own recorder makes one: record on /classroom and save the audio.`);

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.SARVAM_API_KEY?.trim()) stop("SARVAM_API_KEY is missing. Copy .env.example to .env.local in the project folder, add the key, and run this from that folder.");

// Must be set before the pipeline opens its database.
const work = mkdtempSync(path.join(tmpdir(), "after-bell-phase-0-"));
process.env.DATA_DIR = work;
process.env.MOCK_MODE = "false";

// Keep the replies worth reusing. Uploads and signed addresses are left out on purpose.
const saved = path.join("data", "phase-0", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(saved, { recursive: true });
let count = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const sarvam = url.hostname === "api.sarvam.ai";
  const response = await realFetch(input, init);
  if (!response.ok) console.error(`  ${sarvam ? url.pathname : "file storage"} answered ${response.status}: ${(await response.clone().text()).slice(0, 400)}`);
  const kind = !sarvam && (init?.method ?? "GET") === "GET" ? "transcript" : url.pathname === "/v2/chat/completions" ? "split" : url.pathname === "/v2/systemone" ? "score" : null;
  if (kind && response.ok) writeFileSync(path.join(saved, `${String(++count).padStart(2, "0")}-${kind}.json`), await response.clone().text());
  return response;
};

const pipeline = await import("../src/lib/notes/pipeline.ts");
const wording = (note: NoteView) => [note.summary, ...note.strengths, ...note.improvements].join(" ");
let failures = 0;
const check = (ok: boolean, text: string) => {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${text}`);
};

try {
  console.log("Sending the recording to Sarvam. This can take a few minutes.");
  const started = Date.now();
  const id = await pipeline.createRecording(new Uint8Array(readFileSync(file)), type);
  await pipeline.process(id);
  let result = pipeline.view(id)!;

  if (result.status === "choose_speaker") {
    console.log("\nVoices heard, longest first. The first is taken as the teacher:");
    for (const s of result.speakers) console.log(`  ${s.speaker}: ${Math.round(s.seconds)} s, "${s.sample}"`);
    pipeline.chooseTeacher(id, result.speakers[0].speaker);
    await pipeline.process(id);
    result = pipeline.view(id)!;
  }
  if (result.status === "failed") {
    failures++;
    console.log(`\nFAIL ${result.error}`);
  } else {
    console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)} s. Notes:`);
    const nameOf = (studentId: number | null) => result.students.find((s) => s.id === studentId)?.name;
    for (const want of expected) {
      const notes = result.notes.filter((n) => nameOf(n.studentId) === want.name);
      console.log(`\n${want.name}`);
      check(notes.length === 1, `one note (found ${notes.length})`);
      for (const note of notes) {
        const text = wording(note);
        console.log(`       ${text}`);
        console.log(`       heard "${note.heardName}", tags ${note.issueTags.join(", ") || "none"}`);
        console.log(`       attention ${note.attention.toFixed(2)}${want.band && ` (spec expects "${want.band}")`}, safety ${note.safety.toFixed(2)}, supported ${note.supported.toFixed(2)}`);
        for (const says of want.says) check(says.test(text), `keeps ${says.source}`);
        if (want.tag) check(note.issueTags.some((t) => t === want.tag), `tagged ${want.tag}`);
        check(note.status === "draft" && !note.reasons.length, note.status === "draft" ? `clear to approve${note.reasons.length ? `: ${note.reasons.join(", ")}` : ""}` : `not marked ${note.status}`);
      }
    }
    const extra = result.notes.filter((n) => !expected.some((e) => e.name === nameOf(n.studentId)));
    console.log("\nAnyone else");
    check(!extra.length, `no other notes${extra.map((n) => `: "${n.heardName}" ${n.summary}`).join("")}`);
  }
} finally {
  (globalThis as { afterBellDb?: { close(): void } }).afterBellDb?.close();
  rmSync(work, { recursive: true, force: true });
}

console.log(`\nSarvam's replies: ${saved}`);
console.log(failures ? `NOT PASSED: ${failures} problem(s).` : "PASSED. Also read the five notes yourself: a program can't judge whether the wording is fair.");
process.exitCode = failures ? 1 : 0;
