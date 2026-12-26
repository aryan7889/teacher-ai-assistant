"use client";

import { Check, CircleAlert, Loader2, RotateCcw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { NoteView, RecordingView } from "@/lib/notes/types";
import { routes } from "@/lib/site";
import { day } from "@/lib/notes/labels";
import { NoteCard } from "./note-card";

const button = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
export const primary = `${button} bg-ink text-white hover:bg-blazer`;
export const secondary = `${button} border border-ink/20 bg-white hover:border-ink/50`;

export type Send = (route: string, method: "POST" | "PATCH", body?: object) => Promise<boolean>;

export function Review({ initial }: { initial: RecordingView }) {
  const [recording, setRecording] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { id, status, notes } = recording;
  const working = status === "transcribing" || status === "splitting";

  useEffect(() => {
    if (!working) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const next = await fetch(`/api/recordings/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null), () => null);
      if (stopped) return;
      setProblem(next ? null : "Lost the connection. Still trying.");
      if (next) setRecording(next);
      timer = setTimeout(poll, 2000);
    };
    timer = setTimeout(poll, 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [working, id]);

  const send: Send = useCallback(async (route, method, body) => {
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch(route, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error ?? "That didn’t work. Try again.");
      setRecording(result);
      return true;
    } catch (error) {
      setProblem(error instanceof TypeError ? "The app can’t be reached. Check that it is running, then try again." : (error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const reload = async () => {
    const next = await fetch(`/api/recordings/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null), () => null);
    if (next) setRecording(next);
  };

  const personal = notes.filter((n) => n.status === "teacher_only");
  const unclear = notes.filter((n) => n.status === "draft" && n.reasons.length);
  const clear = notes.filter((n) => n.status === "draft" && !n.reasons.length);
  const approved = notes.filter((n) => n.status === "approved");
  const callable = approved.some((n) => recording.students.find((s) => s.id === n.studentId)?.hasParent);
  const removed = notes.filter((n) => n.status === "rejected");
  const section = (title: string, hint: string, list: NoteView[]) =>
    list.length > 0 && (
      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-ink-soft">{hint}</p>
        <ul className="mt-4 grid gap-4">
          {list.map((note) => (
            <NoteCard key={note.id} note={note} students={recording.students} send={send} busy={busy} reload={reload} />
          ))}
        </ul>
      </section>
    );

  return (
    <main className="mx-auto max-w-4xl px-5 pb-40 pt-10 sm:px-8">
      <p className="text-ink-soft">{day(recording.createdAt)}</p>
      <h1 className="mt-1 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        {status === "choose_speaker" ? "Which voice is yours?" : status === "failed" ? "The notes aren’t ready" : working ? "Making your notes" : status === "approved" ? "All notes approved" : "Review your notes"}
      </h1>
      {recording.practice && (
        <p className="mt-5 rounded-2xl bg-sun-light/70 px-5 py-3.5">
          <strong className="font-semibold">Practice mode.</strong> These notes come from a sample class, not from what you recorded.
        </p>
      )}

      <div role="status">
        {working && (
          <p className="mt-8 flex items-center gap-3 text-lg">
            <Loader2 className="size-6 animate-spin text-blazer" aria-hidden />
            {status === "transcribing" ? "Listening to your class recording…" : "Writing a note for each student…"}
          </p>
        )}
      </div>

      {status === "failed" && (
        <div className="mt-8">
          <p className="flex items-start gap-3 text-lg"><CircleAlert className="mt-1 size-5 shrink-0 text-[#b0412d]" aria-hidden />{recording.error}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => send(`/api/recordings/${id}/retry`, "POST")} className={primary}><RotateCcw className="size-5" aria-hidden />Try Again</button>
            <Link href={routes.classroom} className={secondary}>Record Again</Link>
          </div>
        </div>
      )}

      {status === "choose_speaker" && (
        <>
          <p className="mt-4 text-lg text-ink-soft">More than one person was speaking. Only your words are used for the notes.</p>
          <ul className="mt-6 grid gap-4">
            {recording.speakers.map(({ speaker, sample }, i) => (
              <li key={speaker} className="rounded-3xl bg-white p-6 shadow-card">
                {i === 0 && <p className="mb-2 font-semibold text-blazer">Spoke the most, so probably you</p>}
                <blockquote className="line-clamp-3 text-lg">“{sample}”</blockquote>
                <button type="button" disabled={busy} onClick={() => send(`/api/recordings/${id}/speaker`, "POST", { speaker })} className={`mt-4 ${i === 0 ? primary : secondary}`}>
                  This Is Me
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {(status === "ready" || status === "approved") && (
        <>
          {!notes.length && <p className="mt-8 text-lg">No student’s name was heard in this recording. Say each student’s name before their feedback.</p>}
          {personal.length > 0 && (
            <section className="mt-10 rounded-[2rem] bg-[#f8dfd8] p-5 sm:p-7">
              <h2 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight"><ShieldAlert className="size-6 shrink-0" aria-hidden />Handle personally</h2>
              <p className="mt-1">This may be about a child’s safety or health. It will never go into a call to a parent.</p>
              <ul className="mt-4 grid gap-4">
                {personal.map((note) => <NoteCard key={note.id} note={note} students={recording.students} send={send} busy={busy} reload={reload} />)}
              </ul>
            </section>
          )}
          {section("Check these first", "They can’t be approved until they’re clear.", unclear)}
          {section("Ready to approve", "Each note uses only what you said.", clear)}
          {section("Approved", "Saved to each student’s history.", approved)}

          {(recording.notMentioned.length > 0 || recording.unused.length > 0) && (
            <section className="mt-12 grid gap-8 border-t border-ink/15 pt-8 sm:grid-cols-2">
              {recording.notMentioned.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold">Not mentioned: {recording.notMentioned.length} {recording.notMentioned.length === 1 ? "student" : "students"}</h2>
                  <p className="mt-1 text-ink-soft">{recording.notMentioned.join(", ")}</p>
                </div>
              )}
              {recording.unused.length > 0 && (
                <details open>
                  <summary className="cursor-pointer text-lg font-semibold">Not used in any note: {recording.unused.length} {recording.unused.length === 1 ? "line" : "lines"}</summary>
                  <ul className="mt-1 text-ink-soft">{recording.unused.map((line, i) => <li key={i}>“{line}”</li>)}</ul>
                </details>
              )}
            </section>
          )}
          {removed.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">Removed</h2>
              <ul className="mt-2 grid gap-2">
                {removed.map((note) => (
                  <li key={note.id} className="flex flex-wrap items-center gap-x-3 text-ink-soft">
                    <span>{note.heardName || "No name heard"}: {note.summary}</span>
                    <button type="button" disabled={busy} onClick={() => send(`/api/notes/${note.id}`, "PATCH", { removed: false })} className="min-h-11 font-semibold text-blazer underline underline-offset-4">Put Back</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {(problem || clear.length > 0 || status === "approved") && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/10 bg-wall/95 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 sm:px-8">
            {problem ? (
              <p role="alert" className="flex items-center gap-2 font-medium text-[#9c3522]"><CircleAlert className="size-5 shrink-0" aria-hidden />{problem}</p>
            ) : (
              <p className="text-ink-soft">{status === "approved" ? (callable ? "The parents are on your call list. Nobody has been called yet." : "No parent is saved for these students, so nobody will be called.") : unclear.length ? `${unclear.length} still ${unclear.length === 1 ? "needs" : "need"} checking` : "Nothing is sent to parents yet."}</p>
            )}
            {clear.length > 0 ? (
              <button type="button" disabled={busy} onClick={() => send(`/api/recordings/${id}/approve`, "POST")} className={`${primary} max-sm:w-full`}>
                <Check className="size-5" aria-hidden />
                {unclear.length ? `Approve ${clear.length} clear ${clear.length === 1 ? "note" : "notes"}` : clear.length === 1 ? "Approve this note" : `Approve all ${clear.length} notes`}
              </button>
            ) : status === "approved" && <Link href={callable ? routes.calls : routes.students} className={`${primary} max-sm:w-full`}>{callable ? "See the Call List" : "See Your Class"}</Link>}
          </div>
        </div>
      )}
    </main>
  );
}
