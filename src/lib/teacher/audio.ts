import { buildTrack, type SpeechTrack } from "./lip-sync";

let shared: AudioContext | null = null;

/** Call inside a click or tap: browsers only let audio start from one. */
export function unlockAudio(): AudioContext {
  if (!shared || shared.state === "closed") shared = new AudioContext({ latencyHint: "interactive" });
  if (shared.state !== "running") void shared.resume();
  return shared;
}

export function closeAudio() {
  void shared?.close();
  shared = null;
}

export type Clip = { text: string; buffer: AudioBuffer; track: SpeechTrack };

export async function prepareClip(context: AudioContext, text: string, bytes: ArrayBuffer): Promise<Clip> {
  const buffer = await context.decodeAudioData(bytes);
  return { text, buffer, track: buildTrack(text, buffer.getChannelData(0), buffer.sampleRate) };
}

export type Playback = { clip: Clip; time: () => number; done: Promise<void>; stop: () => void };

/** Plays a clip and exposes the time the listener is actually hearing. */
export function playClip(context: AudioContext, clip: Clip, output: AudioNode): Playback {
  const source = context.createBufferSource();
  source.buffer = clip.buffer;
  source.connect(output);
  const startAt = context.currentTime + 0.05;
  const done = new Promise<void>((resolve) => {
    source.onended = () => {
      source.disconnect();
      resolve();
    };
  });
  source.start(startAt);
  const latency = context.outputLatency || context.baseLatency || 0;
  return {
    clip,
    time: () => context.currentTime - startAt - latency,
    done,
    stop: () => source.stop(),
  };
}
