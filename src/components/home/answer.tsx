"use client";

import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { secondary } from "@/components/notes/review";
import { MAX_MESSAGE } from "@/lib/messages/types";

/** A parent's question, with room to answer it. The assistant says the answer in the parent's next call. */
export function Answer({ question, guardianName, onSent }: { question: { id: number; text: string }; guardianName: string; onSent: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = `answer-${question.id}`;

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await fetch(`/api/questions/${question.id}/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answer: text }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    onSent();
  }

  return (
    <form onSubmit={send} className="mt-3 border-l-2 border-sun pl-4">
      <p className="text-lg">Asked: “{question.text}”</p>
      <label htmlFor={field} className="mt-2 block font-semibold">Your answer</label>
      <textarea id={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_MESSAGE} rows={2} required aria-describedby={`${field}-hint`} className="mt-1.5 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3 text-lg" />
      <p id={`${field}-hint`} className="text-ink-soft">The assistant tells {guardianName} exactly this in their next call.</p>
      {problem && <p role="alert" className="mt-2 font-medium text-[#9c3522]">{problem}</p>}
      <button type="submit" disabled={busy || !text.trim()} className={`${secondary} mt-3`}><Send className="size-5" aria-hidden />Approve Answer</button>
    </form>
  );
}
