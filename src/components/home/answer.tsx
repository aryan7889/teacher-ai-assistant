"use client";

import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AnswerBox, answerField, answerFits } from "@/components/learned/answer-box";
import { secondary } from "@/components/notes/review";
import { MAX_QUESTION } from "@/lib/learned/types";

/** A parent's question, with room to answer it. The assistant says the answer in the parent's next call. */
export function Answer({ question, guardianName, onSent }: { question: { id: number; text: string; general: boolean }; guardianName: string; onSent: (remembered: boolean) => void }) {
  const [text, setText] = useState("");
  /** Ticked for general questions, until the teacher decides otherwise. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const [asked, setAsked] = useState(question.text);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const remember = choice ?? question.general;
  const field = `answer-${question.id}`;

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await fetch(`/api/questions/${question.id}/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answer: text, ...(remember && { remember: asked }) }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    onSent(remember);
  }

  return (
    <form onSubmit={send} className="mt-3 border-l-2 border-sun pl-4">
      <p className="text-lg">Asked: “{question.text}”</p>
      <div className="mt-2"><AnswerBox id={field} label="Your answer" value={text} onChange={setText} onSpeaking={setSpeaking} about={question.text} describedBy={`${field}-hint`} /></div>
      <p id={`${field}-hint`} className="mt-2 text-ink-soft">The assistant tells {guardianName} exactly this in their next call.</p>
      <label className="mt-2 flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" checked={remember} onChange={(e) => setChoice(e.target.checked)} className="size-5 accent-blazer" />
        Remember this for everybody who asks
      </label>
      {remember && (
        <div className="mb-1">
          <label htmlFor={`${field}-asked`} className="block text-ink-soft">New callers can hear it too. Use general words, and leave out anything about one family.</label>
          <input id={`${field}-asked`} value={asked} onChange={(e) => setAsked(e.target.value)} maxLength={MAX_QUESTION} required className={answerField} />
        </div>
      )}
      {problem && <p role="alert" className="mt-2 font-medium text-[#9c3522]">{problem}</p>}
      <button type="submit" disabled={busy || speaking || !answerFits(text)} className={`${secondary} mt-3`}><Send className="size-5" aria-hidden />{busy ? "Saving…" : "Approve Answer"}</button>
    </form>
  );
}
