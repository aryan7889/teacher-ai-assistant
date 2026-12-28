"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AnswerBox, answerField, answerFits } from "@/components/learned/answer-box";
import { primary, secondary } from "@/components/notes/review";
import { MAX_QUESTION, type Learned } from "@/lib/learned/types";

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

/** Everything the assistant has learned from the team, to correct or take back. */
export function LearnedList({ items }: { items: Learned[] }) {
  const [editing, setEditing] = useState<Learned | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();

  async function send(id: number, method: "PUT" | "DELETE", body?: object) {
    setBusy(true);
    setProblem(null);
    const response = await fetch(`/api/learned/${id}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    setEditing(null);
    router.refresh();
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (editing) void send(editing.id, "PUT", { question: editing.question, answer: editing.answer });
  }

  return (
    <section id="learned" className="mx-auto max-w-4xl scroll-mt-6 px-5 pb-24 sm:px-8">
      <h2 className="text-2xl font-semibold tracking-tight">Learned answers</h2>
      <p className="mt-1 text-ink-soft">
        {items.length ? "The assistant tells these to anybody who asks. Change or remove one as soon as it is out of date." : "When you answer a general question on the Report page, you can save the answer here for everybody who asks it later."}
      </p>
      {problem && <p role="alert" className="mt-4 font-medium text-[#9c3522]">{problem}</p>}
      <ul className="mt-4 divide-y divide-ink/10 rounded-3xl bg-white shadow-card empty:hidden">
        {items.map((item) => (
          <li key={item.id} className="px-5 py-5 sm:px-6">
            {editing?.id === item.id ? (
              <form onSubmit={save}>
                <label htmlFor={`learned-q-${item.id}`} className="block font-semibold">Question</label>
                <input id={`learned-q-${item.id}`} value={editing.question} onChange={(e) => setEditing({ ...editing, question: e.target.value })} maxLength={MAX_QUESTION} required className={answerField} />
                <div className="mt-3"><AnswerBox id={`learned-a-${item.id}`} label="Answer" value={editing.answer} onChange={(change) => setEditing((now) => now && { ...now, answer: change(now.answer) })} onSpeaking={setSpeaking} about={item.question} /></div>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="submit" disabled={busy || speaking || !editing.question.trim() || !answerFits(editing.answer)} className={primary}>Save</button>
                  <button type="button" disabled={busy || speaking} onClick={() => { setProblem(null); setEditing(null); }} className={secondary}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <h3 className="break-words text-lg font-semibold">{item.question}</h3>
                <p className="mt-1 break-words text-lg leading-relaxed">{item.answer}</p>
                <p className="mt-1 text-ink-soft">
                  Written on {date(item.updatedAt)}.{item.used > 0 && ` Answered ${item.used} waiting ${item.used === 1 ? "question" : "questions"} for you.`}
                  {!item.inCalls && " There is no room for it during calls, so it is only used after a call."}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" disabled={busy || speaking} onClick={() => { setProblem(null); setEditing(item); }} aria-label={`Change the answer to ${item.question}`} className={secondary}>Change</button>
                  <button type="button" disabled={busy} onClick={() => confirm("Remove this answer? The assistant will pass the question to you again.") && send(item.id, "DELETE")} aria-label={`Remove the answer to ${item.question}`} className={secondary}>Remove</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
