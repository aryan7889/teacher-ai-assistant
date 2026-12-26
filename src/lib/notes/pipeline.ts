/** Takes a recording from audio to approved notes. Each step saves its result, so a retry carries on from there. */
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { queueNotes } from "../calls/queue.ts";
import { transaction } from "../db.ts";
import { dataFolder, practiceMode } from "./config.ts";
import * as practice from "./practice.ts";
import { draftStatus, findRepeats, matchName, otherNames, parseSplit, rankSpeakers, resolveEntries, reviewReasons, swapName, teacherLines, toNote } from "./rules.ts";
import * as sarvam from "./sarvam.ts";
import * as store from "./store.ts";
import type { NewNote, Note, NoteView, RecordingView } from "./types.ts";

const serviceFor = (isPractice: boolean) => (isPractice ? practice : sarvam);
const extensions: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a" };
const typeFor = (file: string) => Object.keys(extensions).find((type) => file.endsWith(`.${extensions[type]}`)) ?? "audio/webm";

export const acceptsAudio = (type: string) => type.split(";")[0] in extensions;

// Work lives in this process. A recording marked busy but not listed here was cut off by a restart.
const shared = globalThis as { afterBellWork?: Set<number> };
const working = (shared.afterBellWork ??= new Set());

export async function createRecording(audio: Uint8Array, type: string) {
  const isPractice = practiceMode();
  const id = store.addRecording(isPractice);
  working.add(id);
  try {
    // Practice mode never uses the audio, so it is not kept.
    if (!isPractice) {
      const folder = path.join(dataFolder(), "uploads");
      await mkdir(folder, { recursive: true });
      const file = path.join(folder, `recording-${id}.${extensions[type.split(";")[0]]}`);
      await writeFile(file, audio);
      store.updateRecording(id, { filePath: file });
    }
  } catch (error) {
    store.updateRecording(id, { status: "failed", error: "The recording couldn’t be stored on this computer." });
    throw error;
  } finally {
    working.delete(id);
  }
  return id;
}

/** Runs every step that is still to do. Never throws: problems are saved for the teacher to see. */
export async function process(id: number) {
  if (working.has(id)) return;
  working.add(id);
  try {
    const service = serviceFor(store.getRecording(id).practice);
    const students = store.listStudents();
    let recording = store.getRecording(id);

    if (!recording.entries) {
      store.updateRecording(id, { status: "transcribing", error: null });
      const file = store.getAudioPath(id) ?? "";
      const entries = await service.transcribe(file, typeFor(file), students);
      if (!entries.length) throw new sarvam.SarvamError("No speech was heard. Check the microphone and record again.");
      const speakers = rankSpeakers(entries);
      store.updateRecording(id, { entries, teacher: speakers.length === 1 ? speakers[0].speaker : null, filePath: null });
      // The class audio is not needed once there is a transcript.
      if (file) await rm(file, { force: true });
      recording = store.getRecording(id);
    }
    if (recording.teacher === null) return store.updateRecording(id, { status: "choose_speaker", error: null });

    store.updateRecording(id, { status: "splitting", error: null });
    const lines = teacherLines(recording.entries!, recording.teacher);
    const attempt = async () => parseSplit(await service.split(lines, students), students, lines.length);
    const parsed = await attempt().catch((error) => {
      if (error instanceof sarvam.SarvamError) throw error;
      return attempt();
    });
    const { entries, unused } = resolveEntries(parsed, lines, students);
    const notes: NewNote[] = [];
    for (const entry of entries) notes.push(toNote(entry, lines, await service.score(entry, entry.lineNumbers.map((n) => lines[n - 1]))));
    transaction(() => {
      store.clearNotes(id);
      notes.forEach((note) => store.addNote(id, note, recording.createdAt));
      store.updateRecording(id, { status: "ready", unused, error: null });
    });
  } catch (error) {
    const known = error instanceof sarvam.SarvamError;
    if (!known) console.error("Recording failed:", error instanceof Error ? error.name : "unknown error");
    store.updateRecording(id, { status: "failed", error: known ? error.message : "The notes couldn’t be made. Try again." });
  } finally {
    working.delete(id);
  }
}

export function chooseTeacher(id: number, speaker: string) {
  const recording = store.getRecording(id);
  if (recording?.status !== "choose_speaker" || !recording.entries?.some((e) => e.speaker === speaker)) return false;
  store.updateRecording(id, { teacher: speaker, status: "splitting" });
  return true;
}

export const canRetry = (id: number) => view(id)?.status === "failed" && !!(store.getRecording(id).entries || store.getRecording(id).practice || store.getAudioPath(id));

export function view(id: number): RecordingView | null {
  const recording = store.getRecording(id);
  if (!recording) return null;
  const { entries, teacher: _, ...rest } = recording;
  if ((rest.status === "transcribing" || rest.status === "splitting") && !working.has(id)) {
    rest.status = "failed";
    rest.error = "The app restarted before the notes were finished. Try again.";
  }
  const students = store.listStudents();
  const approved = store.listApproved();
  const notes = store.listNotes(id).map((note): NoteView => ({
    ...note,
    reasons: reviewReasons(note, students),
    candidates: matchName(note.heardName, students).map((s) => s.id),
    otherNames: otherNames(note, students),
    repeats: findRepeats(note, approved),
  }));
  const mentioned = new Set(notes.flatMap((n) => (n.studentId === null ? n.candidates : [n.studentId])));
  return {
    ...rest,
    speakers: rest.status === "choose_speaker" ? rankSpeakers(entries ?? []) : [],
    students,
    notes,
    notMentioned: students.filter((s) => !s.className && !mentioned.has(s.id)).map((s) => s.name),
  };
}

export type NewStudent = { name: string; className: string | null };
export type NoteChange = {
  studentId?: number;
  newStudent?: NewStudent;
  /** With a student: move only these of the note's quotes, counted from 0, into a note of their own. */
  lines?: number[];
  summary?: string;
  strengths?: string[];
  improvements?: string[];
  textSure?: true;
  removed?: boolean;
};
export type ChangeResult = "ok" | "missing" | "locked" | "exists";

const same = (a: string | null, b: string | null) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
const known = ({ name, className }: NewStudent) => store.listStudents().some((s) => same(s.name, name) && same(s.className, className));

/** Null when this student is already in the list. */
export const addStudent = (student: NewStudent, aliases: string[] = []) =>
  transaction(() => (known(student) ? null : store.addStudent(student.name, student.className, aliases)));

/** Everything the wrong child may be called in a note that is moving to someone else. */
function namesIn(note: Note) {
  const before = store.listStudents().find((s) => s.id === note.studentId);
  return [note.heardName, ...(before ? [before.name, before.name.split(" ")[0], ...before.aliases] : [])];
}

/** Finds or adds the student a note is really about. Null when a "new" student already exists. */
function settleStudent(change: NoteChange, heard: string) {
  if (change.studentId !== undefined) return change.studentId;
  const { name } = change.newStudent!;
  // Remember a name written in another script, such as आदित्य for Aditya. A misheard name is not
  // remembered: it may be a real name, and the next child called that would be taken for this one.
  const otherScript = /\p{L}/u.test(heard) && /\p{Script=Latin}/u.test(heard) !== /\p{Script=Latin}/u.test(name);
  return addStudent(change.newStudent!, otherScript ? [heard.trim()] : []);
}

export async function changeNote(id: number, change: NoteChange): Promise<ChangeResult> {
  const before = store.getNote(id);
  if (!before) return "missing";
  if (before.status === "approved") return "locked";
  if (change.newStudent && known(change.newStudent)) return "exists";
  const moving = change.studentId !== undefined || !!change.newStudent;
  if (moving && change.lines) {
    const lines = [...new Set(change.lines)].filter((n) => n < before.quotes.length);
    if (!lines.length) return "locked"; // The page is showing an older version of this note.
    if (lines.length < before.quotes.length) return moveLines(before, { ...change, lines });
  }

  const next: Partial<Note> = {};
  if (change.textSure) next.textSure = true;
  const wording = { summary: change.summary ?? before.summary, strengths: change.strengths ?? before.strengths, improvements: change.improvements ?? before.improvements };
  if (change.summary !== undefined || change.strengths || change.improvements) {
    const fresh = await serviceOf(before).score(wording, before.quotes);
    // Editing can raise the safety flag but never clear it.
    Object.assign(next, wording, fresh, { textSure: true, safety: Math.max(before.safety, fresh.safety) });
  }
  return transaction(() => {
    // Scoring takes a moment, and the note may have been approved meanwhile.
    const now = store.getNote(id);
    if (now.status === "approved") return "locked";
    const note = { ...now, ...next };
    if (moving) {
      const wrong = namesIn(now);
      const studentId = settleStudent(change, now.heardName);
      if (studentId === null) return "exists";
      const right = store.listStudents().find((s) => s.id === studentId)!;
      const swap = (text: string) => swapName(text, wrong, right);
      Object.assign(note, { studentId, studentSure: true, summary: swap(note.summary), strengths: note.strengths.map(swap), improvements: note.improvements.map(swap) });
    }
    const removed = change.removed ?? now.status === "rejected";
    note.status = removed ? "rejected" : draftStatus(note);
    store.saveNote(note);
    settle(note.recordingId);
    return "ok";
  });
}

const serviceOf = (note: Note) => serviceFor((note.recordingId === null ? null : store.getRecording(note.recordingId))?.practice ?? practiceMode());

/** Splits a note in two: the chosen quotes go to another student, and both notes are written again. */
async function moveLines(before: Note, change: NoteChange): Promise<ChangeResult> {
  const service = serviceOf(before);
  const target = store.listStudents().find((s) => s.id === change.studentId) ?? { name: change.newStudent!.name, aliases: [] };
  const own = store.listStudents().find((s) => s.id === before.studentId);
  const wrong = namesIn(before);
  const moved = before.quotes.filter((_, i) => change.lines!.includes(i));
  const kept = before.quotes.filter((_, i) => !change.lines!.includes(i));
  const rewrite = async (name: string, quotes: string[]) => {
    const { issueTags, ...wording } = await service.write(name, quotes);
    return { ...wording, issueTags, ...(await service.score(wording, quotes)), textSure: false };
  };
  // The quotes stay exactly as they were heard. Only the model sees the right name in them.
  const [theirs, rest] = await Promise.all([
    rewrite(target.name.split(" ")[0], moved.map((quote) => swapName(quote, wrong, target))),
    rewrite(own?.name.split(" ")[0] ?? before.heardName, kept),
  ]);
  // A concern has to end up in one of the two. If neither shows it, neither may be called about.
  if (draftStatus(before) === "teacher_only" && draftStatus(theirs) === "draft" && draftStatus(rest) === "draft") theirs.safety = rest.safety = before.safety;

  return transaction(() => {
    const now = store.getNote(before.id);
    if (now.status !== before.status || now.quotes.length !== before.quotes.length) return "locked";
    const studentId = settleStudent(change, before.heardName);
    if (studentId === null) return "exists";
    store.saveNote({ ...now, ...rest, quotes: kept, status: draftStatus(rest) });
    store.addNote(now.recordingId, { ...theirs, studentId, heardName: now.heardName, studentSure: true, quotes: moved, status: draftStatus(theirs) }, now.createdAt);
    settle(now.recordingId);
    return "ok";
  });
}

/** Approves every clear note and puts it on the call list. Unclear and teacher-only notes stay behind. Safe to call twice. */
export function approveClear(recordingId: number) {
  return transaction(() => {
    const students = store.listStudents();
    const clear = store.listNotes(recordingId).filter((n) => n.status === "draft" && !reviewReasons(n, students).length);
    const approvedAt = new Date().toISOString();
    clear.forEach((note) => store.saveNote({ ...note, status: "approved", approvedAt }));
    queueNotes(clear.map((note) => note.id));
    settle(recordingId);
    return clear.length;
  });
}

/** A recording is finished when no draft is left. */
function settle(recordingId: number | null) {
  if (recordingId === null) return;
  const notes = store.listNotes(recordingId);
  const done = notes.some((n) => n.status === "approved") && !notes.some((n) => n.status === "draft");
  store.updateRecording(recordingId, { status: done ? "approved" : "ready" });
}
