/** Runs the real Sarvam path against stand-in replies shaped like docs.sarvam.ai. Nothing leaves this machine. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";

const folder = mkdtempSync(path.join(tmpdir(), "after-bell-"));
Object.assign(process.env, { DATA_DIR: folder, MOCK_MODE: "false", SARVAM_API_KEY: "test-key" });
const pipeline = await import("./pipeline.ts");
after(() => {
  (globalThis as { afterBellDb?: { close(): void } }).afterBellDb?.close();
  rmSync(folder, { recursive: true, force: true });
});

type Call = { url: string; headers: Headers; body: any };
let calls: Call[] = [];
let splitReplies: { finish_reason: string; content: string }[] = [];
let down = false;
const blob = "https://storage.test/file?sig=1";
const note = (id: number, name: string, line: number) => ({ student_id: id, heard_name: name, summary: "Needs more practice in fractions.", strengths: [], improvements: [], issue_tags: ["concept_gap"], line_numbers: [line] });
const reply = (entries: object[], finish_reason = "stop") => ({ finish_reason, content: JSON.stringify({ entries }) });

beforeEach(() => {
  calls = [];
  down = false;
  splitReplies = [reply([note(4, "Kabir", 1), note(1, "Aman", 2)])];
  // Real waits would only slow the test down.
  globalThis.setTimeout = ((run: () => void) => setImmediate(run)) as unknown as typeof setTimeout;
  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init.headers), body: typeof init.body === "string" ? JSON.parse(init.body) : init.body });
    if (down) return Response.json({}, { status: 403 });
    if (url === blob) return init.method === "PUT" ? new Response(null, { status: 201 }) : Response.json({ transcript: "x", diarized_transcript: { entries: [{ transcript: "Kabir, practise fractions. Aman, practise fractions.", start_time_seconds: 0, end_time_seconds: 5, speaker_id: "0" }] } });
    if (url.endsWith("/job/v1")) return Response.json({ job_id: "job" });
    if (url.endsWith("/upload-files")) return Response.json({ upload_urls: { [calls.at(-1)!.body.files[0]]: { file_url: blob } } });
    if (url.endsWith("/start")) return Response.json({ job_state: "Pending" });
    if (url.endsWith("/status")) return Response.json({ job_state: "Completed", job_details: [{ state: "Success", outputs: [{ file_name: "0.json" }] }] });
    if (url.endsWith("/download-files")) return Response.json({ download_urls: { "0.json": { file_url: blob } } });
    if (url.endsWith("/v2/chat/completions")) {
      const { finish_reason, content } = splitReplies.shift() ?? reply([]);
      return Response.json({ choices: [{ finish_reason, message: { content } }] });
    }
    if (url.endsWith("/v2/systemone")) return Response.json({ answers: { attention: { score: 2 }, safety: { noul: 0.01 }, supported: { noul: 0.95 } } });
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;
});

async function record() {
  const id = await pipeline.createRecording(new Uint8Array([1, 2, 3]), "audio/webm;codecs=opus");
  await pipeline.process(id);
  return id;
}

test("one voice goes straight to notes, and the audio is deleted", async () => {
  const id = await record();
  const v = pipeline.view(id)!;
  assert.equal(v.status, "ready", v.error ?? "");
  assert.equal(v.practice, false);
  assert.equal(v.notes.length, 2);
  assert.deepEqual(v.notes[0].quotes, ["Kabir, practise fractions."]);
  assert.deepEqual(readdirSync(path.join(folder, "uploads")), []);
  const job = calls[0].body.job_parameters;
  assert.equal(job.model, "saaras:v4");
  assert.ok(job.with_diarization && job.keyterms.includes("Kabir Khan"));
  assert.equal(calls.find((c) => c.url === blob)!.headers.get("api-subscription-key"), null, "the key only goes to Sarvam");
});

test("a broken reply is asked for once more, then reported", async () => {
  splitReplies = [{ finish_reason: "stop", content: "not json" }, reply([note(4, "Kabir", 1), note(1, "Aman", 2)])];
  assert.equal(pipeline.view(await record())!.notes.length, 2);
  splitReplies = [reply([note(99, "Kabir", 1), note(1, "Aman", 2)]), reply([note(4, "Kabir", 9), note(4, "Kabir", 1), note(1, "Aman", 2)])];
  const v = pipeline.view(await record())!;
  assert.equal(v.status, "failed");
  assert.equal(v.notes.length, 0);
});

test("a class too long for one reply is done in halves", async () => {
  splitReplies = [reply([], "length"), reply([note(4, "Kabir", 1)]), reply([note(1, "Aman", 2)])];
  assert.equal(pipeline.view(await record())!.notes.length, 2);
  const sent = calls.filter((c) => c.url.includes("chat")).map((c) => JSON.parse(c.body.messages[1].content).teacher_lines.map((l: { line: number }) => l.line));
  assert.deepEqual(sent, [[1, 2], [1], [2]]);
});

test("blank entries for students nobody mentioned are dropped", async () => {
  const blank = { ...note(3, "Ishaan Rao", 1), summary: "", issue_tags: [], line_numbers: [] };
  splitReplies = [reply([note(4, "Kabir", 1), blank, note(1, "Aman", 2)])];
  const v = pipeline.view(await record())!;
  assert.equal(v.status, "ready", v.error ?? "");
  assert.deepEqual(v.notes.map((n) => n.studentId), [4, 1]);
  assert.ok(v.notMentioned.includes("Ishaan Rao"));
});

test("a student the model skipped is asked about again", async () => {
  splitReplies = [reply([note(1, "Aman", 2)]), reply([note(1, "Aman", 2), note(4, "Kabir", 1)])];
  const v = pipeline.view(await record())!;
  assert.deepEqual(v.notes.map((n) => n.studentId), [1, 4], "Kabir is added, and Aman is not repeated");
  assert.deepEqual(v.unused, []);
});

test("a line that is still skipped is shown to the teacher", async () => {
  splitReplies = [reply([note(1, "Aman", 2)])];
  const v = pipeline.view(await record())!;
  assert.equal(v.status, "ready");
  assert.deepEqual(v.unused, ["Kabir, practise fractions."]);
  assert.equal(calls.filter((c) => c.url.includes("chat")).length, 3, "it stops after two more tries");
});

test("a refused key fails clearly, keeps the audio, and can be retried", async () => {
  down = true;
  const id = await record();
  assert.match(pipeline.view(id)!.error!, /API key/);
  assert.ok(existsSync(path.join(folder, "uploads", `recording-${id}.webm`)));
  assert.ok(pipeline.canRetry(id));
  down = false;
  await pipeline.process(id);
  assert.equal(pipeline.view(id)!.status, "ready");
});

test("without a key nothing is sent", async () => {
  delete process.env.SARVAM_API_KEY;
  assert.match(pipeline.view(await record())!.error!, /SARVAM_API_KEY is missing/);
  assert.equal(calls.length, 0);
});
