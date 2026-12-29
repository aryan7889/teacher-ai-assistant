import Image from "next/image";
import { Reveal } from "@/components/ui/reveal";

const beliefs = [
  { title: "You approve every note", body: "Nothing reaches a parent until you say so." },
  { title: "Their child, and only their child", body: "Names of other students are taken out, and children are never compared." },
  { title: "It says it is an AI, and it never guesses", body: "If a fact about a child or your institute is not in what you approved, the question comes to you." },
  { title: "Serious matters stay with you", body: "Danger, bullying or a medical problem is never passed on by a machine. You are told to handle it personally." },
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
            The words are yours. After Bell makes the calls.
          </h2>
          <p className="mt-6 text-lg leading-relaxed text-ink-soft">
            Every evening, teachers and coaching centres become call centres. After Bell takes over the dialling and
            the repeating, and keeps the decisions with the people who know the students.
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
