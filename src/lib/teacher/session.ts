/**
 * One conversation with the teacher. Owns the microphone, the requests and the
 * playback, and publishes a small state object the interface renders.
 *
 *   resting -> starting -> greeting -> listening -> thinking -> speaking -> listening ...
 */
import type { Mood, Speech } from "./animator";
import { closeAudio, playClip, prepareClip, unlockAudio, type Clip, type Playback } from "./audio";
import { Microphone } from "./microphone";

export type Phase = "resting" | "starting" | "greeting" | "listening" | "thinking" | "speaking";
export type Line = { id: number; who: "you" | "teacher"; text: string };
export type Problem = { kind: "mic-blocked" | "mic-missing" | "mic-lost" | "setup" | "service"; message: string };

export type SessionState = {
  phase: Phase;
  recording: boolean;
  muted: boolean;
  /** The learner is mid-sentence. */
  hearing: boolean;
  lines: Line[];
  /** The sentence being spoken now. */
  caption: string | null;
  problem: Problem | null;
  canReplay: boolean;
};

const START: SessionState = {
  phase: "resting", recording: false, muted: false, hearing: false, lines: [], caption: null, problem: null, canReplay: false,
};

const GREETING = "Hello! Welcome to our classroom. I'm so glad you're here. What would you like to work on today?";
const OFFLINE = "I can hear you nicely, but I can't answer yet. My speech service still needs its key. Once that's added, we can start our lesson.";
const SETUP_NOTE = "The teacher's voice service isn't connected yet. Add SARVAM_API_KEY to the server's environment and restart it.";

const MOODS: Record<Phase, Mood> = {
  resting: "idle", starting: "idle", greeting: "greeting", listening: "listening", thinking: "thinking", speaking: "speaking",
};

class ServiceError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function post(path: string, body: BodyInit, type: string, signal: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/teacher/${path}`, { method: "POST", body, headers: { "Content-Type": type }, signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ServiceError("offline", "The connection dropped. Check your internet and try again.");
  }
  if (response.ok) return response;
  const problem = await response.json().catch(() => null);
  throw new ServiceError(problem?.code ?? "upstream", problem?.message ?? "Something went wrong. Please try again.");
}

const postJson = (path: string, body: object, signal: AbortSignal) => post(path, JSON.stringify(body), "application/json", signal);

/** Whole sentences, with short ones joined so the voice keeps its flow. */
export function sentences(text: string): string[] {
  const parts = text.match(/[^.!?।]+(?:[.!?।]+["')\]]*|$)/g) ?? [text];
  const out: string[] = [];
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    // "3.14" and "e.g." are not sentence ends.
    if (out.length && (/\d\.$/.test(out.at(-1)!) && /^\d/.test(part) || /\b(e\.|i\.|Dr\.|Mr\.|Mrs\.|Ms\.)$/.test(out.at(-1)!))) out[out.length - 1] += /^\d/.test(part) ? part : ` ${part}`;
    else if (out.length && out.at(-1)!.length + part.length < 60) out[out.length - 1] += ` ${part}`;
    else out.push(part);
  }
  // The voice service takes limited text per request.
  return out.flatMap((part) => part.match(/.{1,900}(?:\s|$)/g)?.map((p) => p.trim()) ?? [part]);
}

const SCRIPTS: [RegExp, string][] = [
  [/[\u0980-\u09ff]/, "bn-IN"], [/[\u0a00-\u0a7f]/, "pa-IN"], [/[\u0a80-\u0aff]/, "gu-IN"], [/[\u0b00-\u0b7f]/, "od-IN"],
  [/[\u0b80-\u0bff]/, "ta-IN"], [/[\u0c00-\u0c7f]/, "te-IN"], [/[\u0c80-\u0cff]/, "kn-IN"], [/[\u0d00-\u0d7f]/, "ml-IN"],
];

/** The voice to use depends on what she is saying, not on what she was asked. */
function voiceFor(text: string, heard: string): string {
  if (/[\u0900-\u097f]/.test(text)) return heard === "mr-IN" ? "mr-IN" : "hi-IN";
  return SCRIPTS.find(([script]) => script.test(text))?.[1] ?? "en-IN";
}

export class TeacherSession {
  private state = START;
  private listeners = new Set<() => void>();
  private mic: Microphone | null = null;
  private context: AudioContext | null = null;
  private output: AnalyserNode | null = null;
  private scope = new Uint8Array(256);
  private playback: Playback | null = null;
  private turn = new AbortController();
  private lastReply: Clip[] = [];
  private lineId = 0;
  private greeted = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  static readonly initial = () => START;

  get mood(): Mood {
    return this.state.hearing ? "listening" : MOODS[this.state.phase];
  }

  /** What the avatar's mouth should follow right now. */
  get speech(): Speech | null {
    return this.playback && { track: this.playback.clip.track, time: this.playback.time };
  }

  /** Loudness of whoever is talking, 0 to 1. */
  levelNow = (): number => {
    if (!this.playback || !this.output) return this.mic?.level ?? 0;
    this.output.getByteTimeDomainData(this.scope);
    let peak = 0;
    for (const x of this.scope) peak = Math.max(peak, Math.abs(x - 128));
    return Math.min(1, peak / 90);
  };

  /** Index of the word being spoken in the current caption. */
  wordIndex(): number {
    if (!this.playback) return -1;
    const t = this.playback.time();
    const starts = this.playback.clip.track.wordStarts;
    let index = -1;
    while (index + 1 < starts.length && starts[index + 1] <= t) index++;
    return index;
  }

  /** Must be called from a click or tap the first time. */
  startRecording = async () => {
    if (this.state.recording || this.state.phase === "starting") return;
    const { signal } = this.beginTurn();
    this.set({ phase: "starting", problem: null, muted: false });
    const context = this.openAudio();
    const mic = new Microphone(context, {
      onSpeechStart: () => this.set({ hearing: true, problem: null }),
      onFalseStart: () => this.set({ hearing: false }),
      onTurn: (wav) => void this.answerSpeech(wav),
      onLost: () => this.loseMic({ kind: "mic-lost", message: "The microphone was disconnected. Plug it in and start recording again, or type your question." }),
    });
    this.mic = mic;
    try {
      await mic.open();
    } catch (error) {
      if (this.mic === mic) this.loseMic(micProblem(error));
      return;
    }
    if (signal.aborted) return;
    this.set({ recording: true });
    if (this.greeted) return this.listen();
    this.greeted = true;
    await this.guard(signal, () => this.greet(signal));
  };

  /** Turns the microphone off and lets her rest; the conversation stays. */
  stopRecording = () => {
    this.beginTurn();
    this.closeMic();
    this.set({ phase: "resting", recording: false, muted: false });
  };

  setMuted = (muted: boolean) => {
    this.mic?.setMuted(muted);
    this.set({ muted, hearing: false });
  };

  /** "I'm done": send what has been said without waiting for the pause. */
  finishTurn = () => this.mic?.finish();

  /** Stops her mid-sentence and gives the turn back. */
  interrupt = () => {
    this.beginTurn();
    this.settle();
  };

  replay = async () => {
    if (!this.lastReply.length) return;
    this.openAudio();
    const { signal } = this.beginTurn();
    await this.guard(signal, async () => {
      for (const clip of this.lastReply) await this.play(clip, signal);
    });
  };

  ask = async (text: string) => {
    const question = text.trim().slice(0, 2000);
    if (!question) return;
    this.openAudio();
    this.greeted = true;
    const { signal } = this.beginTurn();
    this.set({ problem: null });
    this.addLine("you", question);
    await this.guard(signal, () => this.answer(question, "en-IN", signal));
  };

  dismissProblem = () => this.set({ problem: null });

  /** Leaving the classroom: release the microphone, audio and requests. */
  dispose = () => {
    this.beginTurn();
    this.closeMic();
    this.output?.disconnect();
    this.output = null;
    this.context = null;
    this.lastReply = [];
    this.greeted = false;
    closeAudio();
    this.set(START);
  };

  private set(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private openAudio(): AudioContext {
    const context = unlockAudio();
    if (this.context !== context) {
      this.context = context;
      this.output = context.createAnalyser();
      this.output.fftSize = 512;
      this.output.connect(context.destination);
    }
    return context;
  }

  /** Cancels whatever is in flight and starts a fresh turn. */
  private beginTurn() {
    this.turn.abort();
    this.turn = new AbortController();
    this.playback?.stop();
    this.playback = null;
    this.mic?.setListening(false);
    this.set({ hearing: false, caption: null });
    return this.turn;
  }

  private closeMic() {
    this.mic?.close();
    this.mic = null;
  }

  private loseMic(problem: Problem) {
    this.beginTurn();
    this.closeMic();
    this.set({ phase: "resting", recording: false, muted: false, problem });
  }

  private listen() {
    this.mic?.setListening(true);
    this.set({ phase: "listening", hearing: false, caption: null });
  }

  /** Back to listening if the microphone is on, otherwise at rest. */
  private settle() {
    if (this.mic && this.state.recording) this.listen();
    else this.set({ phase: "resting", caption: null });
  }

  private async guard(signal: AbortSignal, work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof ServiceError ? error.code : "";
      if (!code) console.error(error);
      if (code === "not_configured") {
        this.set({ problem: { kind: "setup", message: SETUP_NOTE } });
        await this.sayRecorded("offline", OFFLINE, signal).catch(() => {});
      } else {
        this.set({ problem: { kind: "service", message: code ? (error as Error).message : "Something went wrong. Please try again." } });
      }
    }
    if (!signal.aborted) this.settle();
  }

  private async greet(signal: AbortSignal) {
    this.set({ phase: "greeting" });
    let clip: Clip;
    try {
      const { ready } = await (await fetch("/api/teacher/status", { signal })).json();
      if (!ready) throw new ServiceError("not_configured", "");
      clip = await this.voice(GREETING, "en-IN", signal);
    } catch (error) {
      if (signal.aborted) return;
      // Her recorded hello works without the voice service.
      if (error instanceof ServiceError && error.code === "not_configured") this.set({ problem: { kind: "setup", message: SETUP_NOTE } });
      return this.sayRecorded("greeting", GREETING, signal, "greeting");
    }
    if (signal.aborted) return;
    this.lastReply = [clip];
    this.addLine("teacher", GREETING);
    await this.play(clip, signal, "greeting");
  }

  private async sayRecorded(file: string, text: string, signal: AbortSignal, phase: Phase = "speaking") {
    const bytes = await (await fetch(`/teacher/${file}.mp3`, { signal })).arrayBuffer();
    const clip = await prepareClip(this.openAudio(), text, bytes);
    if (signal.aborted) return;
    this.lastReply = [clip];
    this.addLine("teacher", text);
    await this.play(clip, signal, phase);
  }

  private async answerSpeech(wav: Blob) {
    const { signal } = this.beginTurn();
    this.set({ phase: "thinking" });
    await this.guard(signal, async () => {
      const heard = await (await post("transcribe", wav, "audio/wav", signal)).json();
      if (signal.aborted) return;
      if (!heard.text) {
        this.set({ problem: { kind: "service", message: "I didn't catch that. Could you say it once more?" } });
        return;
      }
      this.addLine("you", heard.text);
      await this.answer(heard.text, heard.language, signal);
    });
  }

  private async answer(question: string, heard: string, signal: AbortSignal) {
    this.set({ phase: "thinking" });
    const history = this.state.lines.slice(-12).map((line) => ({ role: line.who === "you" ? "user" : "assistant", content: line.text }));
    while (history[0]?.role === "assistant") history.shift();
    if (history.at(-1)?.role !== "user") history.push({ role: "user", content: question });
    const { text } = await (await postJson("reply", { messages: history }, signal)).json();
    if (signal.aborted) return;

    const parts = sentences(text);
    const language = voiceFor(text, heard);
    this.lastReply = [];
    let next: Promise<Clip> | null = this.voice(parts[0], language, signal);
    let line: number | null = null;
    for (let i = 0; i < parts.length; i++) {
      const clip: Clip = await next!;
      if (signal.aborted) return;
      // Fetch the following sentence while this one plays, so there is no gap.
      next = i + 1 < parts.length ? this.voice(parts[i + 1], language, signal) : null;
      next?.catch(() => {});
      this.lastReply = [...this.lastReply, clip];
      if (line === null) line = this.addLine("teacher", parts[0]);
      else this.extendLine(line, parts[i]);
      await this.play(clip, signal);
      if (signal.aborted) return;
    }
  }

  private async voice(text: string, language: string, signal: AbortSignal): Promise<Clip> {
    const bytes = await (await postJson("speak", { text, language }, signal)).arrayBuffer();
    return prepareClip(this.openAudio(), text, bytes);
  }

  private async play(clip: Clip, signal: AbortSignal, phase: Phase = "speaking") {
    if (signal.aborted) return;
    const playback = playClip(this.openAudio(), clip, this.output!);
    this.playback = playback;
    this.set({ phase, caption: clip.text, canReplay: true });
    await playback.done;
    if (this.playback === playback) this.playback = null;
  }

  private addLine(who: Line["who"], text: string) {
    const id = ++this.lineId;
    this.set({ lines: [...this.state.lines, { id, who, text }] });
    return id;
  }

  private extendLine(id: number, text: string) {
    this.set({ lines: this.state.lines.map((line) => (line.id === id ? { ...line, text: `${line.text} ${text}` } : line)) });
  }
}

function micProblem(error: unknown): Problem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return { kind: "mic-blocked", message: "The microphone is blocked. Allow it from the icon beside the address bar, then start recording again. You can also type your question." };
  }
  if (name === "NotFoundError") return { kind: "mic-missing", message: "No microphone was found. Connect one and start recording again, or type your question." };
  if (name === "NotSupportedError") return { kind: "mic-missing", message: "This page can only use the microphone over https or on localhost. You can still type your question." };
  return { kind: "mic-lost", message: "The microphone couldn't start. Another app may be using it. You can also type your question." };
}

/** Shared so the landing page's button can hand over to the classroom. */
export const session = new TeacherSession();
