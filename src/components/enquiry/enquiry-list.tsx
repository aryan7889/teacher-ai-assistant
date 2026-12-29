"use client";

import { Check, CircleAlert, Phone, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Conversation } from "@/components/calls/conversation";
import { SaveAnswer } from "@/components/learned/save-answer";
import { primary, secondary } from "@/components/notes/review";
import type { Enquiry } from "@/lib/enquiries/enquiries";
import { languages } from "@/lib/languages";
import { routes } from "@/lib/site";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const about = ({ status, summary, warning }: Enquiry) =>
  status === "missed" ? "The call was cut off. They may still be interested."
  : summary ?? (warning ? null : "The conversation is being checked.");

/** New people for staff to call back. `NeedsYouList` on the same page keeps it up to date. */
export function EnquiryList({ items }: { items: Enquiry[] }) {
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Enquiry | null>(null);
  const [taught, setTaught] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();

  async function mark(item: Enquiry, handled: boolean) {
    setBusy(true);
    setProblem(null);
    const response = await fetch(`/api/enquiries/${item.id}/handled`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handled }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setProblem(result?.error ?? "The app can’t be reached. Check that it is running, then try again.");
    setTaught(false);
    setLast(handled ? item : null);
    router.refresh();
  }

  return (
    <section id="enquiries" className="mt-12 scroll-mt-6">
      <h2 className="text-2xl font-semibold tracking-tight">New enquiries</h2>
      <p className="mt-1 text-ink-soft">{items.length ? "The assistant doesn’t call them back. Please call each of them yourself." : "Nobody is waiting for a call back. New people who ask the assistant about joining appear here."}</p>
      <div role="status">
        {last && (
          <p className="mt-4 flex flex-wrap items-center gap-x-3 rounded-2xl bg-sun-light/70 px-5 py-1.5">
            <Check className="size-5 shrink-0" aria-hidden />
            <span>{last.name} is marked as handled.</span>
            <button type="button" disabled={busy} onClick={() => mark(last, false)} className="min-h-11 font-semibold text-blazer underline underline-offset-4">Undo</button>
          </p>
        )}
        {taught && (
          <p className="mt-4 flex items-center gap-3 rounded-2xl bg-sun-light/70 px-5 py-3">
            <Check className="size-5 shrink-0" aria-hidden />
            <span>The assistant now gives this answer to everybody who asks. <Link href={`${routes.setup}#learned`} className="font-semibold text-blazer underline underline-offset-4">See learned answers</Link></span>
          </p>
        )}
      </div>
      {problem && <p role="alert" className="mt-4 flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{problem}</p>}
      <ul className="mt-4 grid gap-4">
        {items.map((item) => (
          <li key={item.id} className={`rounded-3xl p-5 shadow-card sm:p-6 ${item.warning ? "bg-[#f8dfd8]" : "bg-white"}`}>
            {item.warning && <p className="mb-1 flex items-start gap-2 font-semibold text-[#8a2e1d]"><ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{item.warning}</p>}
            <h3 className="break-words text-xl font-semibold tracking-tight">{[item.name, item.course].filter(Boolean).join(" · ")}</h3>
            <p className="text-ink-soft"><time dateTime={item.createdAt}>{when(item.createdAt)}</time>{item.language !== "en-IN" && `. Speaks ${languages[item.language]}`}</p>
            {about(item) && <p className="mt-1.5 text-lg leading-relaxed">{about(item)}</p>}
            {item.questions.map((question, i) => (
              <div key={i} className="mt-2 text-lg">
                <p><strong className="font-semibold">Not answered:</strong> “{question}”</p>
                {item.answers[i] !== null
                  ? <p className="mt-1 border-l-2 border-sun pl-4"><strong className="font-semibold">Your saved answer:</strong> {item.answers[i]}</p>
                  : <SaveAnswer enquiryId={item.id} asked={question} onSaved={() => { setLast(null); setTaught(true); router.refresh(); }} />}
              </div>
            ))}
            <Conversation caller={item.name} lines={item.conversation.map(({ role, content }) => ({ assistant: role === "bot", text: content }))} />
            <div className="mt-4 flex flex-wrap gap-3">
              <a href={`tel:+91${item.phone}`} aria-label={`Call ${item.name}`} className={primary}><Phone className="size-5" aria-hidden />Call {item.name.split(" ")[0]}</a>
              <button type="button" disabled={busy} onClick={() => mark(item, true)} aria-label={`Mark ${item.name} as handled`} className={secondary}><Check className="size-5" aria-hidden />Handled</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
