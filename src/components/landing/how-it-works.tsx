"use client";

import { useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { Reveal } from "@/components/ui/reveal";

const steps = [
  {
    title: "Set up your classroom",
    body: "Add your classes, subjects and the topics you are covering this term.",
    drawing: "M12 20 H84 V66 H12 Z M4 66 H92 M30 66 L24 84 M66 66 L72 84 M24 34 H52 M24 44 H64 M24 54 H44",
  },
  {
    title: "Let AI assist with teaching tasks",
    body: "Ask for a plan, a quiz or a worksheet. Edit the draft until it sounds like you.",
    drawing: "M20 78 L26 58 L66 18 L80 32 L40 72 Z M58 26 L72 40 M26 58 L40 72 M80 62 V78 M72 70 H88 M22 16 V28 M16 22 H28",
  },
  {
    title: "Track progress and improve learning outcomes",
    body: "Watch understanding build week by week and act on it early.",
    drawing: "M12 12 V82 H88 M24 66 L42 50 L56 58 L82 24 M68 24 H82 V38",
  },
];

/** The lesson on the blackboard: a chalk line links the steps and draws itself as you scroll. */
export function HowItWorks() {
  const board = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: board, offset: ["start 0.75", "end 0.8"] });
  const eased = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  // Wiping a finished line keeps the stroke even; dash-based drawing breaks once the wave is stretched.
  const wipe = useTransform(eased, (v) => `inset(-1rem ${still ? 0 : (1 - v) * 100}% -1rem 0)`);

  return (
    <section id="how-it-works" className="bg-wall px-3 sm:px-8">
      <div
        ref={board}
        className="relative mx-auto max-w-7xl rounded-3xl border-[10px] border-[#b67b41] bg-board px-6 py-16 text-chalk shadow-lift sm:border-[14px] sm:px-12 lg:px-16 lg:py-24"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl bg-[radial-gradient(60%_80%_at_20%_10%,rgb(255_255_255/0.09),transparent),radial-gradient(50%_60%_at_85%_90%,rgb(255_255_255/0.06),transparent)] shadow-[inset_0_4px_24px_rgb(0_0_0/0.5)]"
        />
        <ChalkFilter />

        <Reveal className="relative max-w-2xl">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            Three steps, then back to your class.
          </h2>
        </Reveal>

        <div className="relative mt-14 lg:mt-20">
          <m.svg
            aria-hidden
            viewBox="0 0 1000 60"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-6 hidden h-16 w-full lg:block"
            style={{ clipPath: wipe }}
          >
            <path
              d="M60 30 C160 -10 260 70 390 30 S600 -10 700 30"
              className="fill-none stroke-sun"
              strokeWidth="3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </m.svg>

          <ol className="relative grid gap-12 lg:grid-cols-3 lg:gap-10">
            {steps.map(({ title, body, drawing }, index) => (
              <li key={title} className="relative">
                {index < steps.length - 1 && (
                  <m.span
                    data-reveal
                    aria-hidden
                    className="absolute -bottom-12 left-[2.65rem] top-[5.5rem] w-[3px] origin-top bg-sun lg:hidden"
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true, amount: 0.6 }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <Reveal delay={index * 0.15} className="flex gap-6 lg:block">
                  <div className="grid size-[5.5rem] shrink-0 place-items-center rounded-full border-2 border-chalk/60 bg-board lg:size-28">
                    <svg viewBox="0 0 96 96" className="size-12 overflow-visible lg:size-16" aria-hidden>
                      <path
                        d={drawing}
                        className="fill-none stroke-chalk"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        filter="url(#chalk)"
                      />
                    </svg>
                  </div>
                  <div className="lg:mt-8 lg:max-w-xs">
                    <h3 className="text-2xl font-semibold leading-tight tracking-tight">
                      <span className="text-sun">{index + 1}.</span> {title}
                    </h3>
                    <p className="mt-3 text-lg leading-relaxed text-chalk/80">{body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** Roughens clean strokes so they read as chalk. */
function ChalkFilter() {
  return (
    <svg aria-hidden className="absolute size-0">
      <filter id="chalk" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" result="grain" />
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="3.5" />
      </filter>
    </svg>
  );
}
