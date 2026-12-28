"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MAX_DICTATION_SECONDS } from "@/lib/messages/types";
import { ClassRecorder, clock } from "@/lib/recorder";

type Props = {
  /** sample: practice mode, so these are not the speaker's words. */
  onText: (text: string, sample: boolean) => void;
  className: string;
  purpose?: "message" | "institute" | "answer";
  /** Which box it fills, for screen readers, when a page has several. */
  label?: string;
  disabled?: boolean;
  /** True from the first tap until the text is there. */
  onBusy?: (busy: boolean) => void;
};

/** Records up to 30 seconds and hands back the text. */
export function Speak({ onText, className, purpose = "message", label, disabled, onBusy }: Props) {
  const [recorder] = useState(() => new ClassRecorder());
  const { phase, seconds, clip, problem } = useSyncExternalStore(recorder.subscribe, recorder.getState, ClassRecorder.initial);
  const [writing, setWriting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const deliver = useRef(onText);
  useEffect(() => {
    deliver.current = onText;
  }, [onText]);

  useEffect(() => recorder.dispose, [recorder]);
  // A second early, so the clip is never over Sarvam's limit.
  useEffect(() => {
    if (phase === "recording" && seconds >= MAX_DICTATION_SECONDS - 1) recorder.stop();
  }, [phase, seconds, recorder]);

  const send = useCallback(async (blob: Blob) => {
    setWriting(true);
    const response = await fetch(`/api/messages/dictate${purpose === "message" ? "" : `?for=${purpose}`}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setWriting(false);
    if (response?.ok && result?.text) deliver.current(result.text, result.sample === true);
    else setFailed(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
  }, [purpose]);

  const sent = useRef<Blob | null>(null);
  useEffect(() => {
    if (!clip || sent.current === clip.blob) return;
    sent.current = clip.blob;
    void send(clip.blob);
  }, [clip, send]);

  const recording = phase === "recording";
  const wait = phase === "starting" || writing;
  const busy = recording || wait;
  const tell = useRef(onBusy);
  useEffect(() => {
    tell.current = onBusy;
  }, [onBusy]);
  useEffect(() => tell.current?.(busy), [busy]);
  return (
    <div>
      <button
        type="button"
        disabled={wait || disabled}
        onClick={() => {
          setFailed(null);
          if (recording) recorder.stop();
          else void recorder.start();
        }}
        className={`${className} ${recording ? "bg-[#b0412d] text-white hover:bg-[#9c3522]" : "bg-ink text-white hover:bg-blazer"}`}
      >
        {wait ? <Loader2 className="size-5 animate-spin" aria-hidden /> : recording ? <Square className="size-4 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
        {writing ? "Writing it down" : phase === "starting" ? "Turning on the microphone" : recording ? "Stop" : "Speak"}
        {label && <span className="sr-only"> {label}</span>}
      </button>
      <span role="status" className="ml-3 text-ink-soft">{recording && <>Listening <span className="tabular-nums">{clock(seconds)}</span> of {clock(MAX_DICTATION_SECONDS)}</>}</span>
      {(failed ?? problem) && <p role="alert" className="mt-2 font-medium text-[#9c3522]">{failed ?? problem}</p>}
    </div>
  );
}
