/**
 * Records class feedback from the microphone. Independent of React: read
 * `getState` after each `subscribe` call, and `level` every frame.
 */
export type Phase = "ready" | "starting" | "recording" | "paused" | "done";
export type Clip = { blob: Blob; url: string; seconds: number; extension: string };
export type RecorderState = { phase: Phase; seconds: number; clip: Clip | null; problem: string | null };

const INITIAL: RecorderState = { phase: "ready", seconds: 0, clip: null, problem: null };

export class ClassRecorder {
  static readonly initial = () => INITIAL;

  private state = INITIAL;
  private listeners = new Set<() => void>();
  private stream: MediaStream | null = null;
  private media: MediaRecorder | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private samples = new Float32Array(1024);
  private loudness = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Seconds recorded before the current stretch, and when that stretch began. */
  private banked = 0;
  private since = 0;
  /** Changes whenever a start is abandoned, so a late permission answer is ignored. */
  private attempt = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  /** Current loudness from 0 to 1. */
  level = () => {
    if (!this.analyser || this.state.phase !== "recording") return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const x of this.samples) sum += x * x;
    const now = Math.min(1, Math.sqrt(Math.sqrt(sum / this.samples.length) * 6));
    return (this.loudness += (now - this.loudness) * 0.5);
  };

  start = async () => {
    if (this.state.phase !== "ready" && this.state.phase !== "done") return;
    const attempt = ++this.attempt;
    this.dropClip();
    this.set({ ...INITIAL, phase: "starting" });
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new DOMException("", "NotSupportedError");
      // Room sound is kept: the class recording is transcribed later, and other voices are separated there.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: true, channelCount: 1 } });
      if (attempt !== this.attempt) return stream.getTracks().forEach((track) => track.stop());
      this.stream = stream;
      stream.getAudioTracks()[0].addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.stop();
        this.set({ problem: "The microphone was disconnected, so the recording stopped there." });
      });

      this.context = new AudioContext();
      void this.context.resume();
      this.analyser = this.context.createAnalyser();
      this.context.createMediaStreamSource(stream).connect(this.analyser);

      // Plenty for speech, and an hour stays near 15 MB.
      const media = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
      const chunks: Blob[] = [];
      media.ondataavailable = (event) => event.data.size && chunks.push(event.data);
      media.onstop = () => {
        if (this.media !== media) return;
        const type = media.mimeType || "audio/webm";
        const seconds = this.elapsed();
        this.release();
        const blob = new Blob(chunks, { type });
        const url = URL.createObjectURL(blob);
        this.set({ phase: "done", seconds, clip: { blob, url, seconds, extension: type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm" } });
      };
      media.start(1000);
      this.media = media;
      this.banked = 0;
      this.run();
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.release();
      this.set({ ...INITIAL, problem: explain(error) });
    }
  };

  pause = () => {
    if (this.state.phase !== "recording") return;
    this.media?.pause();
    this.banked = this.elapsed();
    this.since = 0;
    clearInterval(this.timer);
    this.set({ phase: "paused", seconds: this.banked });
  };

  resume = () => {
    if (this.state.phase !== "paused") return;
    this.media?.resume();
    this.run();
  };

  stop = () => {
    if (!this.media || this.media.state === "inactive") return;
    this.banked = this.elapsed();
    this.since = 0;
    clearInterval(this.timer);
    this.media.stop();
  };

  report = (problem: string) => this.set({ problem });
  dismissProblem = () => this.set({ problem: null });

  /** Turns the microphone off and forgets everything. */
  dispose = () => {
    this.attempt++;
    const { media } = this;
    this.release();
    if (media && media.state !== "inactive") media.stop();
    this.dropClip();
    this.set(INITIAL);
  };

  private run() {
    this.since = performance.now();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.set({ seconds: this.elapsed() }), 250);
    this.set({ phase: "recording" });
  }

  private elapsed() {
    return this.banked + (this.since ? (performance.now() - this.since) / 1000 : 0);
  }

  private release() {
    clearInterval(this.timer);
    const { stream, context } = this;
    this.stream = this.media = this.context = this.analyser = null;
    this.banked = this.since = this.loudness = 0;
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close();
  }

  private dropClip() {
    if (this.state.clip) URL.revokeObjectURL(this.state.clip.url);
  }

  private set(next: Partial<RecorderState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((listener) => listener());
  }
}

function explain(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "The microphone is blocked. Allow it from the icon beside the address bar, then start recording again.";
  if (name === "NotFoundError") return "No microphone was found. Connect one and start recording again.";
  if (name === "NotSupportedError") return "This browser can only record on a secure page. Open the site over https or on localhost.";
  return "The microphone couldn’t start. Another app may be using it.";
}

export const clock = (seconds: number) => {
  const whole = Math.floor(seconds);
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(whole / 60);
  return minutes < 60 ? `${minutes}:${pad(whole % 60)}` : `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(whole % 60)}`;
};
