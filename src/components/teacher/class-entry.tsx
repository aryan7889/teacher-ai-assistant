"use client";

import { Mic } from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { unlockAudio } from "@/lib/teacher/audio";
import { routes } from "@/lib/site";

type Entry = {
  enter: (from: DOMRect) => void;
  /** The classroom calls this once it has something to show. */
  arrive: () => void;
  /** True once if the learner came in through a Start Recording button. */
  claimStart: () => boolean;
};

const EntryContext = createContext<Entry | null>(null);

export function useClassEntry() {
  const entry = useContext(EntryContext);
  if (!entry) throw new Error("useClassEntry needs ClassEntryProvider");
  return entry;
}

/** Sunlight that spreads from the button, fills the screen, then clears to the classroom. */
export function ClassEntryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const still = useReducedMotion();
  const [origin, setOrigin] = useState<string | null>(null);
  const wantsStart = useRef(false);
  const safety = useRef<ReturnType<typeof setTimeout>>(undefined);

  const arrive = useCallback(() => {
    clearTimeout(safety.current);
    setOrigin(null);
  }, []);
  const claimStart = useCallback(() => {
    const wanted = wantsStart.current;
    wantsStart.current = false;
    return wanted;
  }, []);
  const enter = useCallback((from: DOMRect) => {
    unlockAudio();
    wantsStart.current = true;
    setOrigin(`${from.x + from.width / 2}px ${from.y + from.height / 2}px`);
    clearTimeout(safety.current);
    safety.current = setTimeout(() => setOrigin(null), 8000);
  }, []);
  const value = useMemo(() => ({ enter, arrive, claimStart }), [enter, arrive, claimStart]);

  return (
    <EntryContext value={value}>
      {children}
      <AnimatePresence>
        {origin && (
          <m.div
            key="sunlight"
            className="fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(circle_at_70%_30%,#fff6e2,#f8dcae_55%,#ecc083)]"
            initial={still ? { opacity: 0 } : { clipPath: `circle(0% at ${origin})` }}
            animate={still ? { opacity: 1 } : { clipPath: `circle(150% at ${origin})` }}
            exit={{ opacity: 0, scale: still ? 1 : 1.06 }}
            transition={{ duration: still ? 0.2 : 0.75, ease: [0.6, 0, 0.2, 1] }}
            onAnimationComplete={(done) => {
              // Exit animations report here too; only the reveal should navigate.
              if (typeof done === "object" && "clipPath" in done || (still && typeof done === "object" && "opacity" in done && done.opacity === 1)) router.push(routes.classroom);
            }}
          >
            <p className="font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">Your teacher is on her way</p>
          </m.div>
        )}
      </AnimatePresence>
    </EntryContext>
  );
}

export function StartRecordingButton({ className = "" }: { className?: string }) {
  const { enter } = useClassEntry();
  const router = useRouter();
  const warmed = useRef(false);
  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    router.prefetch(routes.classroom);
    void fetch("/teacher/teacher.glb", { priority: "low" }).catch(() => {});
  };
  return (
    <button
      type="button"
      onPointerEnter={warm}
      onFocus={warm}
      onClick={(event) => {
        warm();
        enter(event.currentTarget.getBoundingClientRect());
      }}
      className={`group inline-flex h-14 items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-white px-5 text-lg font-semibold text-ink shadow-[0_10px_30px_-10px_rgb(8_14_26/0.6)] transition duration-300 ease-settle hover:-translate-y-0.5 hover:bg-chalk active:translate-y-0 active:scale-[0.98] ${className}`}
    >
      <Mic className="size-5 text-[#c4513c]" aria-hidden />
      Start Recording
    </button>
  );
}
