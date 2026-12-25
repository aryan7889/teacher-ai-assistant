"use client";

import { useEffect, useRef } from "react";

const BARS = 21;

/** Bars that follow whoever is talking. Reads the level each frame without re-rendering. */
export function Waveform({ level, active, className = "" }: { level: () => number; active: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[];
    const rest = () => bars.forEach((bar) => (bar.style.transform = "scaleY(0.12)"));
    if (!active) return rest();
    const history = new Array<number>(Math.ceil(BARS / 2)).fill(0);
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 40) return;
      last = now;
      history.unshift(level());
      history.pop();
      const middle = (BARS - 1) / 2;
      bars.forEach((bar, i) => {
        const away = Math.abs(i - middle);
        const size = Math.max(0.12, history[Math.round(away)] * (1 - (away / BARS) * 1.1));
        bar.style.transform = `scaleY(${size.toFixed(3)})`;
      });
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      rest();
    };
  }, [active, level]);

  return (
    <div ref={box} aria-hidden className={`flex h-8 items-center gap-[3px] ${className}`}>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className="h-full w-[3px] rounded-full bg-current transition-transform duration-75" style={{ transform: "scaleY(0.12)" }} />
      ))}
    </div>
  );
}
