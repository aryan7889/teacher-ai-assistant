import { ArrowDown, Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { Reveal } from "@/components/ui/reveal";
import { EnquiryVisual } from "./coaching-visuals";
import { CallListVisual } from "./feature-visuals";

const services = [
  {
    who: "For schools",
    title: "The calls after school, handled.",
    points: ["Speak once about the whole class", "Approve one short note per student", "Every parent gets one call, most urgent first"],
    visual: <CallListVisual />,
    link: { href: "#schools", label: "See How Schools Use It" },
    look: { card: "bg-white", scene: "bg-[#e7ebee]", who: "text-blazer", points: "text-ink-soft", check: "text-blazer" },
  },
  {
    who: "For coaching centres",
    title: "New enquiries, answered.",
    points: ["Approve your courses, fees and timings once", "New parents talk to your assistant, with no PIN", "Your team sees whom to call back, and why"],
    visual: <EnquiryVisual />,
    link: { href: "#coaching", label: "See How Coaching Uses It" },
    look: { card: "bg-blazer text-white", scene: "bg-ink/30 text-ink", who: "text-sun", points: "text-white/85", check: "text-sun" },
  },
];

/** The first thing below the film: both services side by side, the same size. */
export function Services() {
  return (
    <div className="mx-auto max-w-6xl">
      <Reveal className="max-w-3xl">
        <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
          One assistant for schools and coaching centres.
        </h2>
      </Reveal>
      <ul className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {services.map(({ who, title, points, visual, link, look }, index) => (
          <li key={who}>
            <Reveal delay={index * 0.12} className="h-full">
              <article className={`group flex h-full flex-col overflow-hidden rounded-[1.75rem] shadow-card transition duration-500 ease-settle hover:-translate-y-1.5 hover:shadow-lift ${look.card}`}>
                <div aria-hidden className={`grid h-52 grid-cols-1 place-items-center overflow-hidden px-6 ${look.scene}`}>
                  {visual}
                </div>
                <div className="flex flex-1 flex-col items-start p-6 sm:p-8">
                  <p className={`font-semibold ${look.who}`}>{who}</p>
                  <h3 className="mt-1 text-3xl font-bold leading-tight tracking-[-0.02em]">{title}</h3>
                  <ul className={`mb-7 mt-4 space-y-2 text-lg leading-snug ${look.points}`}>
                    {points.map((point) => (
                      <li key={point} className="flex gap-3">
                        <Check className={`mt-0.5 size-5 shrink-0 ${look.check}`} aria-hidden />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <ButtonLink href={link.href} size="sm" className="mt-auto">
                    {link.label}
                    <ArrowDown className="size-4" aria-hidden />
                  </ButtonLink>
                </div>
              </article>
            </Reveal>
          </li>
        ))}
      </ul>
    </div>
  );
}
