/** Takes a recording from audio to approved notes. Each step saves its result, so a retry carries on from there. */
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { queueNotes } from "../calls/queue.ts";
import { transaction } from "../db.ts";
import { dataFolder, practiceMode } from "./config.ts";
import * as practice from "./practice.ts";
import { draftStatus, findRepeats, matchName, otherNames, parseSplit, rankSpeakers, resolveEntries, reviewReasons, teacherLines, toNote } from "./rules.ts";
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
export type NoteChange = { studentId?: number; newStudent?: NewStudent; summary?: string; strengths?: string[]; improvements?: string[]; textSure?: true; removed?: boolean };

export async function changeNote(id: number, change: NoteChange): Promise<"ok" | "missing" | "locked" | "exists"> {
  const before = store.getNote(id);
  if (!before) return "missing";
  if (before.status === "approved") return "locked";
  const next: Partial<Note> = {};
  if (change.studentId !== undefined) Object.assign(next, { studentId: change.studentId, studentSure: true });
  if (change.textSure) next.textSure = true;
  const wording = { summary: change.summary ?? before.summary, strengths: change.strengths ?? before.strengths, improvements: change.improvements ?? before.improvements };
  if (change.summary !== undefined || change.strengths || change.improvements) {
    const recording = before.recordingId === null ? null : store.getRecording(before.recordingId);
    const fresh = await serviceFor(recording?.practice ?? practiceMode()).score(wording, before.quotes);
    // Editing can raise the safety flag but never clear it.
    Object.assign(next, wording, fresh, { textSure: true, safety: Math.max(before.safety, fresh.safety) });
  }
  return transaction(() => {
    // Scoring takes a moment, and the note may have been approved meanwhile.
    const now = store.getNote(id);
    if (now.status === "approved") return "locked";
    if (change.newStudent) {
      const { name, className } = change.newStudent;
      const same = (a: string | null, b: string | null) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
      if (store.listStudents().some((s) => same(s.name, name) && same(s.className, className))) return "exists";
      // Speech to text may spell the name differently, or in Hindi. Remember that for next time.
      const heard = now.heardName.trim();
      const known = !heard || [name, name.split(" ")[0]].some((n) => same(n, heard));
      Object.assign(next, { studentId: store.addStudent(name, className, known ? [] : [heard]), studentSure: true });
    }
    const note = { ...now, ...next };
    const removed = change.removed ?? now.status === "rejected";
    note.status = removed ? "rejected" : draftStatus(note);
    store.saveNote(note);
    settle(note.recordingId);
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
