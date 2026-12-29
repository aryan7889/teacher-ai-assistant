"use client";

import { ArrowRight, Phone, Sparkles } from "lucide-react";
import { useReducedMotion, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { StartRecordingButton } from "@/components/classroom/class-entry";
import { ButtonLink } from "@/components/ui/button-link";
import { routes, site } from "@/lib/site";
import { ClassroomFilm } from "./classroom-film";
import { FloatingCards } from "./floating-cards";

const headline = ["Speak once.", "Reach every parent."];

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end start"] });
  const filmY = useTransform(scrollYProgress, [0, 1], ["0%", still ? "0%" : "16%"]);
  const cardsY = useTransform(scrollYProgress, [0, 1], [0, still ? 0 : -90]);

  return (
    <section
      ref={section}
      id="home"
      className="relative isolate flex min-h-[max(100svh,47rem)] lg:min-h-[max(100svh,40rem)] flex-col justify-end overflow-hidden bg-ink text-white"
    >
      {/* Phones keep the film in the upper part so the crop stays on the teacher. */}
      <m.div style={{ y: filmY }} className="absolute inset-x-0 top-0 h-[66%] md:h-full">
        <div className="absolute inset-0 animate-settle-in">
          <ClassroomFilm />
          <Sunbeams />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink via-ink/60 to-transparent md:h-[62%] md:via-ink/65" />
        </div>
      </m.div>

      <m.div style={{ y: cardsY }} className="pointer-events-none absolute inset-0">
        <FloatingCards />
      </m.div>

      <div className="pointer-events-none relative z-10 mx-auto w-full max-w-[90rem] px-5 pb-20 sm:px-8 lg:pb-24 xl:px-14">
        <AssistantNote />
        <div className="mt-5 grid items-end gap-x-8 xl:gap-x-14 gap-y-5 lg:grid-cols-[auto_minmax(0,25rem)] lg:justify-between">
          <h1 className="pointer-events-auto text-[clamp(2.65rem,6.3vw,6.25rem)] font-bold leading-[0.98] tracking-[-0.035em]">
            {headline.map((line, index) => (
              <span
                key={line}
                className="block animate-rise"
                style={{ animationDelay: `${0.25 + index * 0.14}s` }}
              >
                {line}{" "}
              </span>
            ))}
          </h1>
          <div className="pointer-events-auto animate-rise" style={{ animationDelay: "0.6s" }}>
            <p className="max-w-xl text-lg leading-relaxed text-white/90">{site.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={routes.getStarted} className="max-sm:w-full">
                Get Started
                <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
              </ButtonLink>
              <StartRecordingButton className="max-sm:order-first max-sm:w-full" />
              {/* The only one here that needs no teacher password. */}
              <ButtonLink href={routes.enquiry} variant="glass" className="max-sm:w-full">
                <Phone className="size-5" aria-hidden />
                Talk to the Assistant
              </ButtonLink>
              {/* Only where there is room: the menu leads there too. */}
              <ButtonLink href="#features" variant="glass" className="max-xl:hidden">
                Explore Features
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Light spilling from the windows on the left of the film. */
function Sunbeams() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden mix-blend-soft-light">
      <div className="absolute -left-[10%] -top-[20%] h-[130%] w-[24%] origin-top -rotate-[38deg] animate-sunbeam bg-gradient-to-b from-sun-light to-transparent blur-2xl" />
      <div className="absolute -top-[20%] left-[10%] h-[120%] w-[14%] origin-top -rotate-[38deg] animate-sunbeam bg-gradient-to-b from-sun-light to-transparent blur-2xl [animation-delay:-5s]" />
    </div>
  );
}

function AssistantNote() {
  return (
    <div className="w-fit animate-rise max-[359px]:hidden" style={{ animationDelay: "0.1s" }}>
      <p className="glass flex items-center gap-2.5 rounded-full py-2 pl-3 pr-4 text-sm">
        <Sparkles className="size-4 shrink-0 text-sun" aria-hidden />
        <span>
          <span className="font-semibold">After Bell</span>
          <span className="ml-2 text-white/85 max-sm:hidden">2 parents need you. The rest are done.</span>
        </span>
        <span aria-hidden className="flex gap-1">
          {[0, 0.2, 0.4].map((delay) => (
            <span key={delay} className="size-1.5 animate-typing rounded-full bg-sun" style={{ animationDelay: `${delay}s` }} />
          ))}
        </span>
      </p>
    </div>
  );
}
