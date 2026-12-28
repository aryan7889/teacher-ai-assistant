"use client";

import { Check, CircleAlert, Phone, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Answer } from "@/components/home/answer";
import { primary, secondary } from "@/components/notes/review";
import type { NeedsYou } from "@/lib/home/home";
import { routes } from "@/lib/site";

const REFRESH_MS = 5000;
const names = new Intl.ListFormat("en-IN", { type: "conjunction" });

export function NeedsYouList({ items }: { items: NeedsYou[] }) {
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<NeedsYou | null>(null);
  /** The parent whose question was just answered. */
  const [answered, setAnswered] = useState<{ name: string; remembered: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();

  // Calls go on while the page is open, so keep the whole page up to date.
  useEffect(() => {
    router.refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  async function mark(item: NeedsYou, handled: boolean) {
    setBusy(true);
    setProblem(null);
    const response = await fetch("/api/handled", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: item.kind, id: item.id, handled }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    setAnswered(null);
    setLast(handled ? item : null);
    router.refresh();
  }

  return (
    <section className="mt-12">
      <h2 className="text-2xl font-semibold tracking-tight">
        {items.length === 0 ? "Nobody needs you right now" : `${items.length} ${items.length === 1 ? "needs" : "need"} you today`}
      </h2>
      {items.length === 0 && <p className="mt-1 text-ink-soft">Serious matters, parents’ questions and parents who couldn’t be reached appear here.</p>}
      <div role="status">
        {last && (
          <p className="mt-4 flex flex-wrap items-center gap-x-3 rounded-2xl bg-sun-light/70 px-5 py-1.5">
            <Check className="size-5 shrink-0" aria-hidden />
            <span>{last.guardianName ?? last.students[0]} is marked as handled.</span>
            <button type="button" disabled={busy} onClick={() => mark(last, false)} className="min-h-11 font-semibold text-blazer underline underline-offset-4">Undo</button>
          </p>
        )}
        {answered && (
          <p className="mt-4 flex items-center gap-3 rounded-2xl bg-sun-light/70 px-5 py-3">
            <Check className="size-5 shrink-0" aria-hidden />
            <span>Your answer is in {answered.name}’s next call. <Link href={routes.calls} className="font-semibold text-blazer underline underline-offset-4">Open the call list</Link>{answered.remembered && <span className="block">The assistant now gives it to everybody who asks. <Link href={`${routes.setup}#learned`} className="font-semibold text-blazer underline underline-offset-4">See learned answers</Link></span>}</span>
          </p>
        )}
      </div>
      {problem && <p role="alert" className="mt-4 flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{problem}</p>}
      <ul className="mt-4 grid gap-4">
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}`} className={`rounded-3xl p-5 shadow-card sm:p-6 ${item.kind === "note" ? "bg-[#f8dfd8]" : "bg-white"}`}>
            {item.kind === "note" && <p className="mb-1 flex items-center gap-2 font-semibold text-[#8a2e1d]"><ShieldAlert className="size-5 shrink-0" aria-hidden />Handle personally. No parent is told.</p>}
            <h3 className="text-xl font-semibold tracking-tight">{item.guardianName ?? item.students[0]}</h3>
            {item.guardianName && <p className="text-ink-soft">Parent of {names.format(item.students)}</p>}
            <p className="mt-1.5 text-lg leading-relaxed">{item.reason}</p>
            {item.questions.map((q) => (
              <Answer key={q.id} question={q} guardianName={item.guardianName!} onSent={(remembered) => {
                setLast(null);
                setAnswered({ name: item.guardianName!, remembered });
                router.refresh();
              }} />
            ))}
            <div className="mt-4 flex flex-wrap gap-3">
              {item.phone && <a href={`tel:+91${item.phone}`} className={primary}><Phone className="size-5" aria-hidden />Call {item.guardianName!.split(" ")[0]}</a>}
              {item.recordingId !== null && <Link href={routes.notes(item.recordingId)} className={primary}>Open the Note</Link>}
              {item.readOn !== null && <Link href={routes.student(item.readOn)} className={secondary}>Read the Call</Link>}
              <button type="button" disabled={busy} onClick={() => mark(item, true)} aria-label={`Mark ${item.guardianName ?? item.students[0]} as handled`} className={secondary}><Check className="size-5" aria-hidden />Handled</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
