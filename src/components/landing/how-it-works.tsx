"use client";

import { useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { Reveal } from "@/components/ui/reveal";

type Step = { title: string; body: string; drawing: string };

const schoolSteps: Step[] = [
  {
    title: "Speak once in class",
    body: "Give feedback on many students in one recording, the way you would say it anyway.",
    drawing: "M36 24 C36 8 60 8 60 24 V46 C60 62 36 62 36 46 Z M24 44 C24 80 72 80 72 44 M48 71 V86 M34 86 H62",
  },
  {
    title: "Review and approve",
    body: "Read one short note per student. Fix anything unclear, then approve the rest together.",
    drawing: "M18 10 H70 V40 M18 10 V86 H48 M30 28 H58 M30 42 H56 M30 56 H46 M54 70 L66 82 L88 54",
  },
  {
    title: "After Bell calls, you get one report",
    body: "See who was reached, what each parent said and who needs a call from you.",
    drawing: "M26 12 L38 14 L42 32 L33 39 C38 50 46 58 57 63 L64 54 L82 58 L84 70 C82 80 74 84 66 83 C38 78 18 58 13 30 C12 20 18 13 26 12 Z M58 12 C74 14 82 22 84 38 M56 27 C64 28 68 32 69 40",
  },
];

const coachingSteps: Step[] = [
  {
    title: "Fill in your details",
    body: "Speak or type your courses, fees, timings, teachers and results, just once.",
    drawing: "M20 12 H76 V86 H20 Z M32 32 H37 M47 32 H64 M32 49 H37 M47 49 H64 M32 66 H37 M47 66 H58",
  },
  {
    title: "Approve and share",
    body: "Check the draft and approve it. Then send your enquiry page to new parents.",
    drawing: "M48 10 L80 22 V46 C80 66 66 80 48 88 C30 80 16 66 16 46 V22 Z M33 48 L44 60 L64 36",
  },
  {
    title: "After Bell answers, you call back",
    body: "New parents hear about your centre at once. See who asked, what is still open and whom to call.",
    drawing: "M12 14 H62 V46 H34 L22 58 V46 H12 Z M72 34 H86 V68 H78 V82 L64 68 H38 V58",
  },
];

/** One blackboard, two lessons: schools and coaching centres get the same three steps' worth of space. */
export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-wall px-3 sm:px-8">
      <div
        className="relative mx-auto max-w-7xl rounded-3xl border-[10px] border-[#b67b41] bg-board px-6 py-16 text-chalk shadow-lift sm:border-[14px] sm:px-12 lg:px-16 lg:py-24"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl bg-[radial-gradient(60%_80%_at_20%_10%,rgb(255_255_255/0.09),transparent),radial-gradient(50%_60%_at_85%_90%,rgb(255_255_255/0.06),transparent)] shadow-[inset_0_4px_24px_rgb(0_0_0/0.5)]"
        />
        <ChalkFilter />

        <Reveal className="relative max-w-2xl">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            Three steps, then the evening is yours.
          </h2>
        </Reveal>

        <Lesson label="For schools" steps={schoolSteps} />
        <div aria-hidden className="relative mt-14 border-t-2 border-dashed border-chalk/25 lg:mt-20" />
        <Lesson label="For coaching centres" steps={coachingSteps} />
      </div>
    </section>
  );
}

/** A chalk line links the steps and draws itself as you scroll. */
function Lesson({ label, steps }: { label: string; steps: Step[] }) {
  const row = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: row, offset: ["start 0.8", "end 0.85"] });
  const eased = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  // Wiping a finished line keeps the stroke even; dash-based drawing breaks once the wave is stretched.
  const wipe = useTransform(eased, (v) => `inset(-1rem ${still ? 0 : (1 - v) * 100}% -1rem 0)`);

  return (
    <div ref={row} className="relative mt-12 lg:mt-14">
      <Reveal>
        <h3 className="text-2xl font-semibold tracking-tight text-sun sm:text-3xl">{label}</h3>
      </Reveal>
      <div className="relative mt-8 lg:mt-10">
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
                  <h4 className="text-2xl font-semibold leading-tight tracking-tight">
                    <span className="text-sun">{index + 1}.</span> {title}
                  </h4>
                  <p className="mt-3 text-lg leading-relaxed text-chalk/80">{body}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </div>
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
