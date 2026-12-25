"use client";

import { ArrowLeft, MessageSquareText, X } from "lucide-react";
import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { session, TeacherSession } from "@/lib/teacher/session";
import type { StageStatus } from "./avatar-stage";
import { Caption } from "./caption";
import { useClassEntry } from "./class-entry";
import { ControlDock } from "./control-dock";
import { Conversation } from "./conversation";

const AvatarStage = dynamic(() => import("./avatar-stage").then((module) => module.AvatarStage), { ssr: false });
const getMood = () => session.mood;
const getSpeech = () => session.speech;
const getWord = () => session.wordIndex();

export function Classroom() {
  const state = useSyncExternalStore(session.subscribe, session.getState, TeacherSession.initial);
  const { arrive, claimStart } = useClassEntry();
  const still = useReducedMotion() ?? false;
  const [stage, setStage] = useState<StageStatus>({ state: "loading", progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const inset = useInset();
  const settled = stage.state !== "loading";

  // Lift the sunlight as soon as she is here, or if she is taking a while.
  useEffect(() => {
    const timer = setTimeout(arrive, settled ? 150 : 3500);
    return () => clearTimeout(timer);
  }, [settled, arrive]);

  // Arriving from a Start Recording button means recording should already be starting.
  useEffect(() => {
    if (settled && claimStart()) void session.startRecording();
  }, [settled, claimStart]);

  useEffect(() => {
    const leave = () => session.dispose();
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#d9b98d] text-white">
      <h1 className="sr-only">Classroom</h1>
      <Image src="/teacher/classroom.webp" alt="" fill priority sizes="100vw" className="scale-105 object-cover object-[62%_50%] lg:object-[40%_50%]" />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_90%_at_88%_12%,rgb(255_246_224/0.35),transparent_50%)]" />

      <div className="absolute inset-0">
        <AvatarStage key={attempt} mood={getMood} speech={getSpeech} inset={inset} still={still} onStatus={setStage} />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-ink/65 to-transparent" />

      {stage.state === "loading" && (
        <div role="status" className="absolute inset-0 grid place-items-center lg:right-[26rem]">
          <div className="glass w-64 rounded-3xl p-5 text-center">
            <p className="font-medium">Your teacher is coming in</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full origin-left rounded-full bg-sun transition-transform duration-300" style={{ transform: `scaleX(${Math.max(0.05, stage.progress)})` }} />
            </div>
          </div>
        </div>
      )}
      {stage.state === "failed" && (
        <div role="alert" className="absolute inset-x-5 top-24 z-10 lg:right-[28rem]">
          <div className="glass mx-auto max-w-sm rounded-3xl p-6 text-center">
            <p className="text-lg font-semibold">{stage.reason}</p>
            <p className="mt-1.5 text-white/85">You can still talk and hear the answers.</p>
            <button type="button" onClick={() => { setStage({ state: "loading", progress: 0 }); setAttempt((n) => n + 1); }} className="mt-4 h-11 rounded-full bg-white px-5 font-semibold text-ink transition hover:bg-chalk">
              Try again
            </button>
          </div>
        </div>
      )}

      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-5 lg:right-[26rem]">
        <Link href="/" className="glass inline-flex h-11 items-center gap-2 rounded-full pl-3.5 pr-5 font-semibold transition hover:bg-ink/75">
          <ArrowLeft className="size-5" aria-hidden />
          Leave class
        </Link>
        <button type="button" onClick={() => setPanelOpen(true)} aria-expanded={panelOpen} aria-controls="conversation" className="glass inline-flex h-11 items-center gap-2 rounded-full px-4 font-semibold lg:hidden">
          <MessageSquareText className="size-5" aria-hidden />
          Chat
        </button>
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4 sm:p-6 lg:right-[26rem] *:pointer-events-auto">
        {state.problem && (
          <div role="alert" className="mx-auto flex max-w-[38rem] animate-rise items-start gap-3 rounded-2xl bg-white py-3 pl-5 pr-2 text-ink shadow-lift">
            <p className="py-1.5 leading-snug">{state.problem.message}</p>
            <button type="button" onClick={session.dismissProblem} aria-label="Dismiss" className="grid size-9 shrink-0 place-items-center rounded-full transition hover:bg-ink/10">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        )}
        {state.caption && <Caption key={state.caption} text={state.caption} wordIndex={getWord} />}
        <ControlDock state={state} session={session} ready={settled} />
      </div>

      <aside
        id="conversation"
        aria-label="Conversation panel"
        inert={!panelOpen && inset.right === 0}
        className={`glass absolute inset-x-3 bottom-3 top-20 z-30 flex flex-col rounded-[2rem] transition duration-500 ease-settle lg:inset-y-5 lg:left-auto lg:right-5 lg:w-[24.5rem] lg:translate-y-0 lg:opacity-100 ${panelOpen ? "max-lg:bg-ink/85" : "max-lg:translate-y-8 max-lg:opacity-0"}`}
      >
        <div className="flex items-center justify-between border-b border-white/12 py-3 pl-6 pr-3">
          <h2 className="py-1.5 text-lg font-semibold">Conversation</h2>
          <button type="button" onClick={() => setPanelOpen(false)} aria-label="Close conversation" className="grid size-10 place-items-center rounded-full transition hover:bg-white/15 lg:hidden">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <Conversation lines={state.lines} thinking={state.phase === "thinking"} onAsk={(text) => { setPanelOpen(false); void session.ask(text); }} />
      </aside>
      <noscript>
        <p className="absolute inset-0 z-50 grid place-items-center bg-ink">The classroom needs JavaScript. <a href="/">Go back</a></p>
      </noscript>
    </main>
  );
}

/** Space the panel and dock take, matching the `lg:` layout above. */
function useInset() {
  const [inset, setInset] = useState({ right: 0, bottom: 0 });
  const applied = useRef("");
  useEffect(() => {
    const measure = () => {
      const wide = innerWidth >= 1024;
      const next = { right: wide ? 416 : 0, bottom: wide ? 0 : 110 };
      if (applied.current === JSON.stringify(next)) return;
      applied.current = JSON.stringify(next);
      setInset(next);
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);
  return inset;
}
