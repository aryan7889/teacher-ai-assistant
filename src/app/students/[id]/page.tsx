import { ArrowLeft, NotebookPen, PhoneCall, PhoneIncoming, PhoneMissed } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/notes/app-header";
import type { ReplyType } from "@/lib/calls/types";
import { day, tagLabel } from "@/lib/notes/labels";
import { findRepeats } from "@/lib/notes/rules";
import type { Note } from "@/lib/notes/types";
import { routes } from "@/lib/site";
import { getTimeline, type CallEntry } from "@/lib/students/timeline";

export const metadata: Metadata = { title: "Student", robots: { index: false } };

const replies: Record<ReplyType, string | null> = {
  agreed: "Agreed to help", declined: "Said no", already_done: "Already done", asked_question: "Asked a question", upset: "Was upset", unclear: null,
};
const topicLabels = { feedback: "Feedback", message: "School message", answer: "Your answer" };
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  await connection();
  const data = getTimeline(Number((await params).id));
  if (!data) notFound();
  const { student, guardian, timeline } = data;
  const notes = timeline.flatMap((entry) => (entry.kind === "note" ? [entry.note] : []));
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-8 sm:px-8">
        <Link href={routes.students} className="inline-flex min-h-11 items-center gap-2 font-semibold text-blazer hover:text-ink"><ArrowLeft className="size-5" aria-hidden />Your class</Link>
        <h1 className="mt-2 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">{student.name}</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {[student.className ?? (student.rollNo ? `Roll number ${student.rollNo}` : null), guardian ? `Parent: ${guardian.name}, speaks ${guardian.language}` : "No parent saved, so nobody can be called"].filter(Boolean).join(" · ")}
        </p>
        {!timeline.length && <p className="mt-10 text-lg">Nothing yet. Feedback you approve and calls to the parent appear here.</p>}
        <ol className="mt-10">
          {timeline.map((entry, i) => {
            const Icon = entry.kind === "note" ? NotebookPen : entry.summary === null ? PhoneMissed : entry.incoming ? PhoneIncoming : PhoneCall;
            return (
              <li key={entry.kind === "note" ? `note-${entry.note.id}` : `call-${entry.callId}-${entry.at}`} className="relative grid grid-cols-[2.75rem_1fr] gap-x-4 pb-9 sm:gap-x-6">
                {i < timeline.length - 1 && <span aria-hidden className="absolute bottom-0 left-[1.3125rem] top-11 w-0.5 bg-ink/10" />}
                <span aria-hidden className={`grid size-11 place-items-center rounded-full ${entry.kind === "note" ? "bg-sun-light" : "bg-ink text-white"}`}><Icon className="size-5" /></span>
                <div className="min-w-0 pt-1.5">
                  <p className="text-ink-soft"><time dateTime={entry.at}>{day(entry.at)}, {time(entry.at)}</time></p>
                  {entry.kind === "note" ? <Feedback note={entry.note} all={notes} /> : <Call call={entry} />}
                </div>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}

function Feedback({ note, all }: { note: Note; all: Note[] }) {
  const repeats = findRepeats(note, all);
  const tags = note.issueTags.filter((tag) => tag !== "other").map((tag) => tagLabel(tag, repeats));
  return (
    <>
      <h2 className="mt-0.5 text-xl font-semibold tracking-tight">{["Your feedback", ...tags].join(" · ")}</h2>
      <p className="mt-1 text-lg leading-relaxed">{note.summary}</p>
    </>
  );
}

function Call({ call }: { call: CallEntry }) {
  const reply = call.replyType && call.delivered && replies[call.replyType];
  return (
    <>
      <h2 className="mt-0.5 text-xl font-semibold tracking-tight">
        {call.summary === null ? `${call.guardianName} couldn’t be reached` : !call.delivered ? "Call, message not heard" : `${call.guardianName}${call.incoming ? " called" : " was called"}${reply ? ` · ${reply}` : ""}`}
      </h2>
      {call.topics.length > 0 && (
        <p className="mt-1 text-ink-soft">About: {call.topics.map(({ kind, text }) => (text ? `${topicLabels[kind].toLowerCase()}, “${text}”` : topicLabels[kind].toLowerCase())).join("; ")}</p>
      )}
      {call.summary !== null && <p className="mt-2 border-l-2 border-sun pl-4 text-lg leading-relaxed">{call.summary}</p>}
      {call.questions.map((q, i) => (
        <p key={i} className="mt-2 text-lg"><strong className="font-semibold">Asked:</strong> “{q.text}” {q.answer ? <>You answered: “{q.answer}”</> : <span className="font-semibold text-[#9c3522]">Not answered yet</span>}</p>
      ))}
      {call.conversation.length > 0 && (
        <details className="mt-2">
          <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold text-blazer">Read the conversation</summary>
          <dl className="mt-1 grid gap-3 rounded-3xl bg-white p-5 shadow-card">
            {call.conversation.map((line, i) => (
              <div key={i}>
                <dt className="font-semibold">{line.parent ? "On the phone" : "Assistant"}</dt>
                <dd className="leading-relaxed">{line.text}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}
