"use client";

/** What Parent Phone and the enquiry page share. */
import { CircleAlert, PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Role } from "@/lib/voice/client/types";

export type Line = { role: Role; content: string };

export const round = "inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-full px-8 text-xl font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
export const field = "mt-1.5 min-h-14 w-full rounded-2xl border border-white/40 bg-white px-4 text-xl text-ink";

export function Problem({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-6 flex items-start gap-2.5 text-lg font-medium text-[#ffc2b3]"><CircleAlert className="mt-0.5 size-6 shrink-0" aria-hidden />{children}</p>;
}

/** The call itself: time, live captions and End Call. */
export function InCall({ title, practice, connected, lines, onEnd }: { title: string; practice: boolean; connected: boolean; lines: Line[]; onEnd: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const captions = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!connected) return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
    return () => clearInterval(timer);
  }, [connected]);
  useEffect(() => {
    // In braces, because newer browsers return a promise here and React would take it for a clean-up.
    captions.current?.scrollTo({ top: captions.current.scrollHeight });
  }, [lines]);

  return (
    <>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-lg text-white/85">
          {connected ? <>Connected <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span></> : <span role="status">Connecting…</span>}
        </p>
        {practice && <p className="mt-3 rounded-2xl bg-white/10 px-4 py-2.5">Practice call. Both sides are scripted and there is no sound.</p>}
      </header>
      <div ref={captions} role="log" aria-label="Live captions" tabIndex={0} className="my-5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-3xl bg-white/5 p-5">
        {!lines.length && <p className="m-auto text-center text-xl text-white/80">{connected ? "The assistant speaks first. The words of the call appear here." : practice ? "One moment." : "If your browser asks, allow the microphone."}</p>}
        {lines.map(({ role, content }, i) => (
          <div key={i} className={role === "bot" ? "mr-6" : "ml-6 text-right"}>
            <p className={`font-semibold ${role === "bot" ? "text-sun" : "text-[#a8e0b9]"}`}>{role === "bot" ? "Assistant" : "You"}</p>
            <p className="mt-0.5 text-xl leading-snug">{content}</p>
          </div>
        ))}
      </div>
      <button type="button" onClick={onEnd} className={`${round} bg-[#ffb4a3] text-ink hover:bg-[#ffc9bc]`}>
        <PhoneOff className="size-6" aria-hidden />
        End Call
      </button>
    </>
  );
}
