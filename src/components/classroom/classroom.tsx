"use client";

import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { routes } from "@/lib/site";
import { ClassRecorder, type RecorderState } from "@/lib/recorder";
import { useClassEntry } from "./class-entry";
import { RecorderDock } from "./recorder-dock";
import { TeacherFilm } from "./teacher-film";

const prompts: Record<RecorderState["phase"], string> = {
  ready: "How did your class do today?",
  starting: "Allow the microphone when your browser asks.",
  recording: "Say each student’s name, then your feedback.",
  paused: "Take your time. Carry on when you’re ready.",
  done: "Got it. Listen back, or make the notes.",
};

export function Classroom({ practice }: { practice: boolean }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [recorder] = useState(() => new ClassRecorder());
  const state = useSyncExternalStore(recorder.subscribe, recorder.getState, ClassRecorder.initial);
  const { arrive, claimStart } = useClassEntry();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const { phase, problem } = state;
  const unsaved = phase === "recording" || phase === "paused" || phase === "done";

  // Lift the sunlight once she can be seen, or if the film is slow to load.
  useEffect(() => {
    const timer = setTimeout(() => {
      arrive();
      if (claimStart()) void recorder.start();
    }, ready ? 100 : 3000);
    return () => clearTimeout(timer);
  }, [ready, arrive, claimStart, recorder]);

  useEffect(() => recorder.dispose, [recorder]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [unsaved]);

  async function makeNotes() {
    const { clip } = recorder.getState();
    if (!clip) return;
    setSending(true);
    recorder.dismissProblem();
    try {
      const response = await fetch("/api/recordings", { method: "POST", headers: { "Content-Type": clip.blob.type }, body: clip.blob });
      const result = await response.json().catch(() => null);
      if (response.ok && result) return router.push(routes.notes(result.id)); // Stay busy until the next page opens.
      recorder.report(result?.error ?? "The recording couldn’t be sent. Try again, or save it first.");
    } catch {
      recorder.report("The app can’t be reached. Your recording is still here, so try again.");
    }
    setSending(false);
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-white">
      <h1 className="sr-only">Record class feedback</h1>
      <TeacherFilm onReady={onReady} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ink via-ink/55 to-transparent" />

      <header className="absolute inset-x-0 top-0 z-20 p-4 sm:p-5">
        <Link
          href={routes.home}
          onNavigate={(event) => {
            if (unsaved && !confirm("Leave and discard this recording? Save it first if you want to keep it.")) event.preventDefault();
          }}
          className="glass inline-flex h-11 items-center gap-2 rounded-full pl-3.5 pr-5 font-semibold transition hover:bg-ink/75"
        >
          <ArrowLeft className="size-5" aria-hidden />
          Leave class
        </Link>
      </header>

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
        {problem && (
          <div role="alert" className="flex max-w-[38rem] animate-rise items-start gap-3 rounded-2xl bg-white py-3 pl-5 pr-2 text-ink shadow-lift">
            <p className="py-1.5 leading-snug">{problem}</p>
            <button type="button" onClick={recorder.dismissProblem} aria-label="Dismiss" className="on-light grid size-9 shrink-0 place-items-center rounded-full transition hover:bg-ink/10">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        )}
        <p key={phase} className="max-w-xl animate-rise text-center font-display text-2xl font-semibold leading-tight tracking-tight [text-shadow:0_2px_16px_rgb(15_26_43/0.8)] sm:text-3xl">
          {prompts[phase]}
        </p>
        <RecorderDock state={state} recorder={recorder} makeNotes={makeNotes} sending={sending} />
        {practice && <p className="max-w-md text-center text-sm text-white/85">Practice mode: the notes will come from a sample class, not from your voice.</p>}
      </div>
      <noscript>
        <p className="absolute inset-0 z-50 grid place-items-center bg-ink">Recording needs JavaScript. <a href="/">Go back</a></p>
      </noscript>
    </main>
  );
}
