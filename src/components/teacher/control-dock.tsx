"use client";

import { Check, Loader2, Mic, MicOff, RotateCcw, SkipForward, Square } from "lucide-react";
import type { SessionState, TeacherSession } from "@/lib/teacher/session";
import { Waveform } from "./waveform";

const STATUS = {
  resting: "Ready when you are",
  starting: "Turning on the microphone",
  greeting: "Speaking",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
} as const;

export function statusOf({ phase, muted, hearing }: SessionState) {
  if (phase === "listening" && muted) return "Microphone muted";
  if (phase === "listening" && hearing) return "Hearing you";
  return STATUS[phase];
}

const round = "grid size-12 shrink-0 place-items-center rounded-full transition duration-300 ease-settle active:scale-95";
const quiet = "bg-white/10 text-white hover:bg-white/20";
const main = "inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 font-semibold transition duration-300 ease-settle active:scale-[0.98]";

export function ControlDock({ state, session, ready }: { state: SessionState; session: TeacherSession; ready: boolean }) {
  const { phase, recording, muted, hearing } = state;
  const talking = phase === "speaking" || phase === "greeting";
  const tone = talking ? "text-sun" : hearing ? "text-[#8fd0a4]" : "text-white/75";

  return (
    <div className="glass mx-auto flex w-full max-w-[40rem] flex-wrap items-center justify-center gap-x-4 gap-y-3 rounded-[2rem] p-3 sm:flex-nowrap sm:justify-between sm:pl-6">
      <div className="flex min-w-0 items-center gap-4 max-sm:w-full max-sm:justify-center">
        <Waveform level={session.levelNow} active={talking || (phase === "listening" && !muted)} className={`transition-colors duration-500 ${tone}`} />
        <p role="status" className="truncate font-medium">{statusOf(state)}</p>
      </div>
      <div className="flex items-center gap-2">
        {hearing && (
          <button type="button" onClick={session.finishTurn} className={`${main} bg-white/10 px-4 text-white hover:bg-white/20`}>
            <Check className="size-5" aria-hidden />
            Done
          </button>
        )}
        {(talking || phase === "thinking") && (
          <button type="button" onClick={session.interrupt} aria-label={talking ? "Skip what she is saying" : "Cancel this question"} title={talking ? "Skip" : "Cancel"} className={`${round} ${quiet}`}>
            <SkipForward className="size-5" aria-hidden />
          </button>
        )}
        {state.canReplay && !talking && !hearing && phase !== "thinking" && phase !== "starting" && (
          <button type="button" onClick={session.replay} aria-label="Hear that again" title="Hear that again" className={`${round} ${quiet}`}>
            <RotateCcw className="size-5" aria-hidden />
          </button>
        )}
        {recording && (
          <button
            type="button"
            onClick={() => session.setMuted(!muted)}
            aria-pressed={muted}
            aria-label="Mute microphone"
            title={muted ? "Unmute" : "Mute"}
            className={`${round} ${muted ? "bg-white text-ink hover:bg-chalk" : quiet} ${hearing ? "max-sm:hidden" : ""}`}
          >
            {muted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
          </button>
        )}
        {recording ? (
          <button type="button" onClick={session.stopRecording} className={`${main} bg-[#c4513c] text-white hover:bg-[#ad4430]`}>
            <Square className="size-4 fill-current" aria-hidden />
            <span>Stop<span className="max-[359px]:sr-only"> Recording</span></span>
          </button>
        ) : (
          <button type="button" onClick={session.startRecording} disabled={!ready || phase === "starting"} className={`${main} bg-sun text-ink hover:bg-sun-light disabled:opacity-70`}>
            {phase === "starting" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            Start Recording
          </button>
        )}
      </div>
    </div>
  );
}
