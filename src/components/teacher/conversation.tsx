"use client";

import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Line } from "@/lib/teacher/session";

type Props = { lines: Line[]; thinking: boolean; onAsk: (text: string) => void };

/** Everything said so far, plus a way to type instead of talk. */
export function Conversation({ lines, thinking, onAsk }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [lines, thinking]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={list} role="log" aria-label="Conversation" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-6 py-5">
        {!lines.length && (
          <p className="my-auto text-center leading-relaxed text-white/70">
            What you and your teacher say will appear here.
          </p>
        )}
        {lines.map((line) => (
          <div key={line.id} className={`max-w-[92%] animate-rise ${line.who === "you" ? "self-end" : ""}`}>
            <p className="sr-only">{line.who === "you" ? "You" : "Teacher"}</p>
            <p dir="auto" className={line.who === "you" ? "rounded-2xl rounded-br-md bg-sun px-4 py-2.5 leading-relaxed text-ink" : "leading-relaxed text-white"}>
              {line.text}
            </p>
          </div>
        ))}
        {thinking && (
          <p className="flex gap-1.5 py-2" aria-hidden>
            {[0, 0.2, 0.4].map((delay) => (
              <span key={delay} className="size-2 animate-typing rounded-full bg-sun" style={{ animationDelay: `${delay}s` }} />
            ))}
          </p>
        )}
      </div>
      <form
        className="m-3 mt-0 flex items-center gap-2 rounded-full bg-white/10 p-1.5 pl-5 transition-colors focus-within:bg-white/15"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          onAsk(draft);
          setDraft("");
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          enterKeyHint="send"
          aria-label="Type a question"
          placeholder="Or type a question"
          className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/60"
        />
        <button type="submit" disabled={!draft.trim()} aria-label="Send question" className="grid size-10 shrink-0 place-items-center rounded-full bg-sun text-ink transition disabled:bg-white/10 disabled:text-white/45">
          <SendHorizontal className="size-[1.125rem]" aria-hidden />
        </button>
      </form>
    </div>
  );
}
