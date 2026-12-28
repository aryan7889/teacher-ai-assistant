"use client";

import { useState } from "react";
import { Speak } from "@/components/messages/speak";
import { MAX_ANSWER } from "@/lib/learned/types";

export const answerField = "mt-1.5 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3 text-lg";

export const answerFits = (text: string) => !!text.trim() && text.trim().length <= MAX_ANSWER;

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (change: (now: string) => string) => void;
  /** The form can't be sent while this is true, or the last words would be missing. */
  onSpeaking: (speaking: boolean) => void;
  /** The question, for screen readers, because a page has several boxes. */
  about: string;
  describedBy?: string;
};

/** An answer for the assistant, typed or spoken. Speaking only fills the box: nothing is sent until the team approves it. */
export function AnswerBox({ id, label, value, onChange, onSpeaking, about, describedBy }: Props) {
  const [spoken, setSpoken] = useState<"words" | "sample" | null>(null);
  const over = value.trim().length > MAX_ANSWER;
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {/* No maxLength: what was spoken must never be cut without saying so. */}
      <textarea id={id} value={value} onChange={(event) => { const text = event.target.value; onChange(() => text); }} rows={3} required aria-invalid={over} aria-describedby={[`${id}-count`, describedBy].filter(Boolean).join(" ")} className={answerField} />
      <p id={`${id}-count`} className={`mb-2 ${over ? "font-medium text-[#9c3522]" : "text-ink-soft"}`}>{value.trim().length} of {MAX_ANSWER} characters{over && ". Shorten it, so that nothing is cut off."}</p>
      <Speak
        purpose="answer"
        label={`the answer to ${about}`}
        onBusy={onSpeaking}
        onText={(said, sample) => {
          onChange((now) => `${now.trim()} ${said}`.trim());
          setSpoken(sample ? "sample" : "words");
        }}
        className="inline-flex min-h-12 items-center gap-2 rounded-full px-6 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60"
      />
      <div role="status">
        {spoken === "words" && <p className="mt-2 font-medium">Read it before you save. Numbers and dates can be misheard.</p>}
        {spoken === "sample" && <p className="mt-2 font-medium text-[#9c3522]">Practice mode: this is a sample sentence, not your words. Don’t save it as a real answer.</p>}
      </div>
    </div>
  );
}
