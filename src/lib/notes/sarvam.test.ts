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
let speech = "";
let whoReplies: { finish_reason: string; content: string }[] = [];
let down = false;
const blob = "https://storage.test/file?sig=1";
const reply = (content: string, finish_reason = "stop") => ({ finish_reason, content });
const isNote = (c: Call) => !!c.body?.messages?.[1].content.startsWith("Student:");
let noteReply = "";

beforeEach(() => {
  calls = [];
  down = false;
  speech = "Kabir, practise fractions. Aman, practise fractions.";
  whoReplies = [reply("1: Kabir\n2: Aman")];
  noteReply = "Summary: Fractions need more practice.\nGood: -\nWork on: Fractions; Tables";
  // Real waits would only slow the test down.
  globalThis.setTimeout = ((run: () => void) => setImmediate(run)) as unknown as typeof setTimeout;
  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init.headers), body: typeof init.body === "string" ? JSON.parse(init.body) : init.body });
    if (down) return Response.json({}, { status: 403 });
    if (url === blob) return init.method === "PUT" ? new Response(null, { status: 201 }) : Response.json({ transcript: "x", diarized_transcript: { entries: [{ transcript: speech, start_time_seconds: 0, end_time_seconds: 5, speaker_id: "0" }] } });
    if (url.endsWith("/v2/dictate")) return Response.json({ text: " The fee is pending. " });
    if (url.endsWith("/job/v1")) return Response.json({ job_id: "job" });
    if (url.endsWith("/upload-files")) return Response.json({ upload_urls: { [calls.at(-1)!.body.files[0]]: { file_url: blob } } });
    if (url.endsWith("/start")) return Response.json({ job_state: "Pending" });
    if (url.endsWith("/status")) return Response.json({ job_state: "Completed", job_details: [{ state: "Success", outputs: [{ file_name: "0.json" }] }] });
    if (url.endsWith("/download-files")) return Response.json({ download_urls: { "0.json": { file_url: blob } } });
    if (url.endsWith("/v2/chat/completions")) {
      const { finish_reason, content } = isNote(calls.at(-1)!) ? reply(noteReply) : whoReplies.shift()!;
      return Response.json({ choices: [{ finish_reason, message: { content } }] });
    }
    if (calls.at(-1)!.body?.questions?.homework) {
      const said = calls.at(-1)!.body.state;
      return Response.json({ answers: Object.fromEntries(Object.keys(calls.at(-1)!.body.questions).map((tag) => [tag, { noul: tag === "concept_gap" && said.includes("fractions") ? 0.97 : 0.1 }])) });
    }
    if (Object.keys(calls.at(-1)!.body?.questions ?? {}).some((q) => q.startsWith("line_"))) {
      return Response.json({ answers: Object.fromEntries(Object.entries<string>(JSON.parse(calls.at(-1)!.body.state)).map(([key, text]) => [key, { noul: text.includes("a girl") ? 0.97 : 0.04 }])) });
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
  assert.deepEqual(v.notes[0].issueTags, ["concept_gap"]);
  assert.deepEqual([v.notes[0].strengths, v.notes[0].improvements], [[], ["Fractions", "Tables"]]);
  assert.ok(calls.filter((c) => c.url.includes("chat")).every((c) => c.body.reasoning_effort === "none"));
  assert.deepEqual(readdirSync(path.join(folder, "uploads")), []);
  const job = calls[0].body.job_parameters;
  assert.equal(job.model, "saaras:v4");
  assert.ok(job.with_diarization && job.keyterms.includes("Kabir Khan"));
  assert.equal(calls.find((c) => c.url === blob)!.headers.get("api-subscription-key"), null, "the key only goes to Sarvam");
});

test("a skipped line is asked for once more, then reported, and never lost", async () => {
  whoReplies = [reply("2: Aman"), reply("1: Kabir\n2: Aman")];
  assert.equal(pipeline.view(await record())!.notes.length, 2);
  whoReplies = [reply("2: Aman"), reply("1:\n2: Aman")];
  const v = pipeline.view(await record())!;
  assert.equal(v.status, "failed");
  assert.equal(v.notes.length, 0);
});

test("a broken note is reported", async () => {
  noteReply = "Sorry, I cannot do that.";
  whoReplies.push(whoReplies[0]);
  assert.equal(pipeline.view(await record())!.status, "failed");
});

test("each note is written only from its own student's lines", async () => {
  speech = "Good morning. Kabir, you forgot the test. Revise chapter 4. Dev and Sara, practise fractions. Rohan, sit down. Riya, well done.";
  whoReplies = [reply("1: -\n2: Kabir\n3: Kabir\n4: Dev, Sara\n5: Rohan\n6: Riya")];
  const v = pipeline.view(await record())!;
  assert.deepEqual(v.notes.map((n) => [n.heardName, n.studentId, n.quotes.length]), [["Kabir", 4, 2], ["Dev", 2, 1], ["Sara", 8, 1], ["Rohan", null, 1], ["Riya", null, 1]]);
  assert.deepEqual(v.notes.filter((n) => n.reasons.includes("student")).map((n) => n.heardName), ["Rohan", "Riya"], "unknown and shared names are left to the teacher");
  assert.deepEqual(v.unused, ["Good morning."]);
  assert.ok(calls.filter(isNote).some((c) => c.body.messages[1].content === "Student: Kabir\nLines: Kabir, you forgot the test. Revise chapter 4."));
});

test("a class too long for one reply is done in halves", async () => {
  whoReplies = [reply("1:", "length"), reply("1: Kabir"), reply("1: Kabir\n2: Aman")];
  assert.equal(pipeline.view(await record())!.notes.length, 2);
  const sent = calls.filter((c) => c.url.includes("chat") && !isNote(c)).map((c) => c.body.messages[1].content.match(/^\d+(?=\.)/gm));
  assert.deepEqual(sent, [["1", "2"], ["1"], ["1", "2"]], "the second half also sees the line before it");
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

test("new names, other classes and unnamed children all reach the teacher", async () => {
  speech = "Good morning. Rohan, well done. Zoya from class 7 B helped us. Kabir Sethi, practise fractions. Kabir, well done. I saw a girl crying.";
  whoReplies = [reply("1: -\n2: Rohan\n3: Zoya\n4: Kabir Sethi\n5: Kabir\n6: -")];
  const id = await record();
  const v = pipeline.view(id)!;
  assert.deepEqual(v.notes.map((n) => [n.heardName, n.studentId]), [["Rohan", null], ["Zoya", null], ["Kabir Sethi", null], ["Kabir", 4], ["", null]]);
  assert.deepEqual(v.unused, ["Good morning."]);
  assert.ok(!calls.filter((c) => c.url.includes("chat")).some((c) => c.body.messages[1].content.includes("Aman Gupta")), "the class list would hide new names");

  const [rohan, zoya, sethi, , unnamed] = v.notes;
  assert.equal(await pipeline.changeNote(rohan.id, { newStudent: { name: "Rohan Das", className: null } }), "ok");
  assert.equal(await pipeline.changeNote(zoya.id, { newStudent: { name: "Zoya Ali", className: "7 B" } }), "ok");
  assert.equal(await pipeline.changeNote(sethi.id, { newStudent: { name: "kabir khan", className: null } }), "exists");
  assert.equal(await pipeline.changeNote(sethi.id, { newStudent: { name: "Kabir Sethi", className: null } }), "ok");
  const next = pipeline.view(id)!;
  assert.deepEqual(next.notes.filter((n) => n.reasons.includes("student")).map((n) => n.id), [unnamed.id]);
  assert.ok(next.notMentioned.includes("Aman Gupta") && !next.notMentioned.includes("Zoya Ali"));
  assert.equal(pipeline.approveClear(id), 4, "a student without a parent can still be approved");

  // Next time the new names are known, and a shared first name is asked about.
  speech = "Rohan, well done. Zoya, well done. Kabir, well done.";
  whoReplies = [reply("1: Rohan\n2: Zoya\n3: Kabir")];
  const later = pipeline.view(await record())!;
  assert.deepEqual(later.notes.map((n) => n.reasons), [[], [], ["student"]]);
  assert.ok(!later.notMentioned.includes("Zoya Ali"));
});

test("a name heard in another spelling is remembered", async () => {
  speech = "आदित्य ने अच्छा किया।";
  whoReplies = [reply("1: आदित्य"), reply("1: आदित्य")];
  const [first] = pipeline.view(await record())!.notes;
  await pipeline.changeNote(first.id, { newStudent: { name: "Aditya Singh", className: null } });
  const [second] = pipeline.view(await record())!.notes;
  assert.deepEqual([second.studentId !== null, second.reasons], [true, []]);
});

test("a misheard name can be moved to a new student, wording and all", async () => {
  speech = "Riya Sharma, practise fractions.";
  whoReplies = [reply("1: Riya Sharma")];
  noteReply = "Summary: Riya Sharma needs more practice. Riya can do it.\nGood: -\nWork on: Riya's fractions";
  const id = await record();
  const [riya] = pipeline.view(id)!.notes;
  assert.equal(await pipeline.changeNote(riya.id, { newStudent: { name: "Arya Sen", className: null } }), "ok");
  const v = pipeline.view(id)!;
  assert.equal(v.notes.length, 1);
  assert.equal(v.notes[0].summary, "Arya needs more practice. Arya can do it.");
  assert.deepEqual(v.notes[0].improvements, ["Arya's fractions"]);
  assert.deepEqual(v.notes[0].quotes, ["Riya Sharma, practise fractions."], "what was heard never changes");
  assert.deepEqual(v.notes[0].reasons, []);
  assert.deepEqual(v.students.find((s) => s.name === "Arya Sen")!.aliases, [], "Riya must not mean Arya next time");
});

test("some of a note can be moved to another student", async () => {
  speech = "Ishaan, well done. Now Ishaan, practise fractions.";
  whoReplies = [reply("1: Ishaan\n2: Ishaan")];
  const id = await record();
  const [ishaan] = pipeline.view(id)!.notes;
  calls = [];
  assert.equal(await pipeline.changeNote(ishaan.id, { studentId: 1, lines: [1] }), "ok");
  const [rest, moved] = pipeline.view(id)!.notes;
  assert.deepEqual([rest.studentId, rest.quotes, rest.issueTags], [3, ["Ishaan, well done."], []]);
  assert.deepEqual([moved.studentId, moved.quotes, moved.issueTags, moved.reasons], [1, ["Now Ishaan, practise fractions."], ["concept_gap"], []]);
  assert.ok(calls.filter(isNote).some((c) => c.body.messages[1].content === "Student: Aman\nLines: Now Aman, practise fractions."));
  pipeline.approveClear(id);
  assert.equal(await pipeline.changeNote(moved.id, { studentId: 2, lines: [0] }), "locked");
});

test("moving part of a safety note never lets it through", async () => {
  speech = "Kabir, well done. Kabir is hurt.";
  whoReplies = [reply("1: Kabir\n2: Kabir")];
  const id = await record();
  const [note] = pipeline.view(id)!.notes;
  const { run } = await import("../db.ts");
  run("UPDATE notes SET safety = 0.9, status = 'teacher_only' WHERE id = ?", note.id);
  await pipeline.changeNote(note.id, { studentId: 1, lines: [1] });
  assert.deepEqual(pipeline.view(id)!.notes.map((n) => n.status), ["teacher_only", "teacher_only"]);
});

test("dictation sends the clip and the class names, and gives back the text", async () => {
  const { dictate } = await import("./sarvam.ts");
  assert.equal(await dictate(new Uint8Array([1, 2]), "audio/webm", ["Kabir Khan"]), "The fee is pending.");
  const [{ body, headers }] = calls;
  assert.equal(headers.get("content-type"), null, "fetch adds the form's own type");
  assert.deepEqual([body.get("vocabulary"), body.get("file").type, body.get("file").size], ['[{"word":"Kabir Khan"}]', "audio/webm", 2]);
});

test("without a key nothing is sent", async () => {
  delete process.env.SARVAM_API_KEY;
  assert.match(pipeline.view(await record())!.error!, /SARVAM_API_KEY is missing/);
  assert.equal(calls.length, 0);
});
