"use client";

import { Check, CircleAlert, Clock, Phone, PhoneCall, PhoneMissed } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { primary } from "@/components/notes/review";
import type { Band, ItemKind, QueuedCall } from "@/lib/calls/types";
import { routes } from "@/lib/site";

const groups: { band: Band; title: string; hint: string }[] = [
  { band: "first", title: "Call first", hint: "Needs attention, or a message that is due soon." },
  { band: "next", title: "Next", hint: "Mixed feedback and school messages." },
  { band: "later", title: "Later", hint: "Good news." },
];
const itemLabels: Record<ItemKind, string> = { feedback: "Feedback", message: "School message", answer: "Answer" };
const names = new Intl.ListFormat("en-IN", { type: "conjunction" });

export function CallList({ initial }: { initial: QueuedCall[] }) {
  const [calls, setCalls] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const next = await fetch("/api/queue", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null), () => null);
      if (stopped) return;
      setOffline(!next);
      if (next) setCalls(next.calls);
      timer = setTimeout(poll, 2000);
    };
    timer = setTimeout(poll, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  /** Rings the next parents, most urgent first. The list then updates by itself. */
  async function start() {
    setStarting(true);
    const result = await fetch("/api/queue/start", { method: "POST" }).then((r) => (r.ok ? r.json() : null), () => null);
    setStarting(false);
    setNotice(
      !result ? "The calls couldn’t be started. Check that the app is running, then try again."
      : result.started.length ? null
      : result.reason === "outside_hours" ? "Parents can’t be called at this time of day."
      : result.reason === "busy" ? "Three calls are already going on. Try again when one ends."
      : "Nobody can be called just yet. Good news waits a while, so urgent calls go out first.",
    );
  }

  const waiting = calls.filter((c) => c.status === "waiting");
  const active = calls.filter((c) => c.status === "in_call");
  const finished = calls.filter((c) => c.status !== "waiting" && c.status !== "in_call");

  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Call list</h1>
      <p className="mt-3 text-lg text-ink-soft">
        {waiting.length === 0 ? "No parent is waiting for a call." : `${waiting.length} ${waiting.length === 1 ? "parent is" : "parents are"} waiting for a call.`} Each parent gets one call, with everything in it.
      </p>
      {offline && <p role="alert" className="mt-5 flex items-center gap-2 font-medium text-[#9c3522]"><CircleAlert className="size-5 shrink-0" aria-hidden />Lost the connection. This list may be out of date. Still trying.</p>}
      {waiting.length > 0 && (
        <button type="button" disabled={starting} onClick={start} className={`${primary} mt-5`}><Phone className="size-5" aria-hidden />{active.length ? "Call the Next Parents" : "Start Calls"}</button>
      )}
      {notice && <p role="alert" className="mt-4 flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{notice}</p>}

      {!calls.length && (
        <div className="mt-8">
          <p className="text-lg">Approve a recording’s notes and the parents appear here, most urgent first.</p>
          <Link href={routes.classroom} className="mt-5 inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white transition hover:bg-blazer">Record Your Class</Link>
        </div>
      )}

      <Group title="Calling now" hint="" calls={active} />
      {groups.map(({ band, title, hint }) => <Group key={band} title={title} hint={hint} calls={waiting.filter((c) => c.band === band)} />)}
      <Group title="Finished" hint="From the last day." calls={finished} />
    </main>
  );
}

function Group({ title, hint, calls }: { title: string; hint: string; calls: QueuedCall[] }) {
  return calls.length > 0 && (
    <section className="mt-10">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {hint && <p className="mt-1 text-ink-soft">{hint}</p>}
      <ol className="mt-4 divide-y divide-ink/10 rounded-3xl bg-white shadow-card">
        {calls.map((call) => (
          <li key={call.id} className="grid gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6">
            <div className="min-w-0">
              <h3 className="text-xl font-semibold tracking-tight">{call.guardianName}</h3>
              <p className="text-ink-soft">Parent of {names.format(call.students)}</p>
              <p className="mt-1.5 text-lg">{call.reason}</p>
              {call.items.length > 1 && <p className="text-ink-soft">In this call: {call.items.map((item) => `${itemLabels[item.kind].toLowerCase()} for ${item.studentName.split(" ")[0]}`).join(", ")}</p>}
            </div>
            <Status call={call} />
          </li>
        ))}
      </ol>
    </section>
  );
}

const time = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Status({ call }: { call: QueuedCall }) {
  const [Icon, text, colour] =
    call.status === "in_call" ? (call.ringing ? [PhoneCall, "Ringing", "text-blazer"] : [Phone, "Talking", "text-blazer"])
    : call.status === "done" ? [Check, "Done", "text-[#2c6b46]"]
    : call.status === "needs_teacher" ? [CircleAlert, "Needs you", "text-[#9c3522]"]
    : call.status === "no_answer" ? [PhoneMissed, "Not reached", "text-[#9c3522]"]
    : [Clock, call.earliestAt ? `After ${time(call.earliestAt)}` : "Waiting", "text-ink-soft"];
  return (
    <p className={`flex items-center gap-2 font-semibold ${colour}`}>
      <Icon className="size-5 shrink-0" aria-hidden />
      {text}
      {call.attempts > 0 && call.status === "waiting" && <span className="font-normal">, tried {call.attempts === 1 ? "once" : call.attempts === 2 ? "twice" : `${call.attempts} times`}</span>}
    </p>
  );
}
