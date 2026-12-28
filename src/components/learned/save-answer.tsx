"use client";

import { BookmarkPlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { AnswerBox, answerField, answerFits } from "@/components/learned/answer-box";
import { secondary } from "@/components/notes/review";
import { MAX_QUESTION } from "@/lib/learned/types";

/** For a question from an enquiry. The team calls the person; this keeps the answer for everybody who asks later. */
export function SaveAnswer({ enquiryId, asked, onSaved }: { enquiryId: number; asked: string; onSaved: () => void }) {
  const [question, setQuestion] = useState(asked);
  const [answer, setAnswer] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/learned", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enquiryId, asked, question, answer }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    onSaved();
  }

  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-blazer underline underline-offset-4">Teach the assistant this answer</summary>
      <form onSubmit={save} className="mb-3 border-l-2 border-sun pl-4">
        <p id={`${id}-hint`} className="text-ink-soft">Everybody who asks this later hears your answer. This caller doesn’t, so please tell them yourself.</p>
        <label htmlFor={`${id}-q`} className="mt-2 block font-semibold">Question</label>
        <input id={`${id}-q`} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={MAX_QUESTION} required aria-describedby={`${id}-general`} className={answerField} />
        <p id={`${id}-general`} className="text-ink-soft">Use general words, so it fits similar questions too: “more than 25 students”, not “28 students”.</p>
        <div className="mt-3"><AnswerBox id={`${id}-a`} label="Your answer" value={answer} onChange={setAnswer} onSpeaking={setSpeaking} about={asked} describedBy={`${id}-hint`} /></div>
        {problem && <p role="alert" className="mt-2 font-medium text-[#9c3522]">{problem}</p>}
        <button type="submit" disabled={busy || speaking || !question.trim() || !answerFits(answer)} className={`${secondary} mt-3`}><BookmarkPlus className="size-5" aria-hidden />{busy ? "Saving…" : "Save Answer"}</button>
      </form>
    </details>
  );
}
