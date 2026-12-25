"use client";

import { useEffect, useState } from "react";

/** The sentence she is saying, with words lighting up as they are heard. */
export function Caption({ text, wordIndex }: { text: string; wordIndex: () => number }) {
  const [current, setCurrent] = useState(-1);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setCurrent(wordIndex());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, wordIndex]);

  return (
    <p className="glass mx-auto w-fit max-w-[38rem] animate-rise rounded-3xl max-h-[32svh] overflow-y-auto px-6 py-3.5 text-center text-base font-medium leading-snug sm:text-[1.375rem]">
      {text.split(/\s+/).filter(Boolean).map((word, i) => (
        <span key={i} className={`transition-colors duration-200 ${i <= current ? "text-white" : "text-white/55"}`}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}
