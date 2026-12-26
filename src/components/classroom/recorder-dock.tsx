"use client";

import { ArrowRight, Download, Loader2, Mic, Pause, Play, Square } from "lucide-react";
import { useRef, useState } from "react";
import { clock, type Clip, type ClassRecorder, type RecorderState } from "@/lib/recorder";
import { Waveform } from "./waveform";

const status = { ready: "Ready when you are", starting: "Turning on the microphone", recording: "Listening", paused: "Paused", done: "" };

const round = "grid size-12 shrink-0 place-items-center rounded-full bg-white/10 text-white transition duration-300 ease-settle hover:bg-white/20 active:scale-95";
const main = "inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 font-semibold transition duration-300 ease-settle active:scale-[0.98]";

export function RecorderDock({ state, recorder, makeNotes, sending }: { state: RecorderState; recorder: ClassRecorder; makeNotes: () => void; sending: boolean }) {
  const { phase, seconds, clip } = state;
  const active = phase === "recording" || phase === "paused";

  return (
    <div className="glass flex w-full max-w-[44rem] flex-wrap items-center justify-center gap-x-4 gap-y-3 rounded-[2rem] p-3 sm:flex-nowrap sm:justify-between sm:pl-6">
      {phase === "done" && clip ? (
        <Playback key={clip.url} clip={clip} />
      ) : (
        <div className="flex min-w-0 items-center gap-4 max-sm:w-full max-sm:justify-center">
          <Waveform level={recorder.level} active={phase === "recording"} className={`transition-colors duration-500 ${phase === "recording" ? "text-sun" : "text-white/75"}`} />
          <p className="flex gap-2 font-medium">
            <span role="status">{status[phase]}</span>
            {active && <span role="timer" className="tabular-nums">{clock(seconds)}</span>}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap">
        {clip && (
          <a href={clip.url} download={`class-feedback.${clip.extension}`} aria-label="Save recording" title="Save" className={round}>
            <Download className="size-5" aria-hidden />
          </a>
        )}
        {active && (
          <button type="button" onClick={phase === "paused" ? recorder.resume : recorder.pause} aria-label={phase === "paused" ? "Resume recording" : "Pause recording"} title={phase === "paused" ? "Resume" : "Pause"} className={round}>
            {phase === "paused" ? <Mic className="size-5" aria-hidden /> : <Pause className="size-5 fill-current" aria-hidden />}
          </button>
        )}
        {active ? (
          <button type="button" onClick={recorder.stop} className={`${main} bg-[#c4513c] text-white hover:bg-[#ad4430]`}>
            <Square className="size-4 fill-current" aria-hidden />
            Stop Recording
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!clip || confirm("Record again? This recording will be replaced.")) void recorder.start();
            }}
            disabled={phase === "starting" || sending}
            className={`${main} ${clip ? "bg-white/10 hover:bg-white/20" : "bg-sun text-ink hover:bg-sun-light"} disabled:opacity-70`}
          >
            {phase === "starting" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            {clip ? "Record Again" : "Start Recording"}
          </button>
        )}
        {clip && (
          <button type="button" onClick={makeNotes} disabled={sending} className={`${main} bg-sun text-ink hover:bg-sun-light disabled:opacity-70`}>
            {sending ? "Sending" : "Make Notes"}
            {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowRight className="size-5" aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}

/** Browsers don't store a length in their recordings, so the bar uses the time we measured. */
function Playback({ clip }: { clip: Clip }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const toggle = () => (playing ? audio.current!.pause() : void audio.current!.play());

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 max-sm:w-full max-sm:flex-none">
      <audio
        ref={audio}
        src={clip.url}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
        onEnded={() => { setPlaying(false); setAt(0); }}
      />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause playback" : "Play recording"} className={round}>
        {playing ? <Pause className="size-5 fill-current" aria-hidden /> : <Play className="size-5 translate-x-px fill-current" aria-hidden />}
      </button>
      <div aria-hidden className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-white/20">
        <div className="h-full origin-left rounded-full bg-sun" style={{ transform: `scaleX(${Math.min(1, at / Math.max(clip.seconds, 0.1))})` }} />
      </div>
      <span className="text-sm tabular-nums">{clock(playing || at ? at : clip.seconds)}</span>
    </div>
  );
}
