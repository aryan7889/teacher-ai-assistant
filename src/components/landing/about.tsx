import Image from "next/image";
import { Reveal } from "@/components/ui/reveal";

const beliefs = [
  { title: "You decide", body: "Everything arrives as a draft. Nothing reaches students until you say so." },
  { title: "It should feel like you", body: "Change the tone, the pace or the example. The lesson stays yours." },
  { title: "Time belongs to students", body: "Every task it takes on is there to give you more minutes in the room." },
];

export function About() {
  return (
    <section id="about" className="on-light bg-wall px-5 py-28 sm:px-8 lg:py-40">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift max-lg:aspect-[4/3]">
            <Image
              src="/media/classroom-close.webp"
              alt="The teacher smiling at the front of the class, students at their desks behind her."
              fill
              sizes="(min-width: 1024px) 34rem, 92vw"
              className="object-cover object-[54%_20%]"
            />
          </div>
        </Reveal>
        <Reveal delay={0.12}>
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            Built around the teacher, never instead of one.
          </h2>
          <p className="mt-6 text-lg leading-relaxed text-ink-soft">
            The best part of a school day happens between people. Teacher AI Assistant takes on the preparation and
            paperwork around it, so you walk in ready and leave on time.
          </p>
          <dl className="mt-10 space-y-6">
            {beliefs.map(({ title, body }) => (
              <div key={title} className="border-t border-ink/15 pt-5">
                <dt className="font-display text-xl font-semibold tracking-tight">{title}</dt>
                <dd className="mt-1 leading-relaxed text-ink-soft">{body}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
