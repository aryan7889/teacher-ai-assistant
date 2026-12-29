import { Dot, Library, Search } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

/** What `src/lib/learned` does now. Keep it true: this is shown as working today. */
const today = [
  { title: "Your team answers once", body: "A parent asks something new. Your team’s answer is saved, in your team’s own words." },
  { title: "The question comes back, in other words", body: "Embeddings compare the meaning, in English or Hindi, and find the closest saved answers." },
  { title: "A second check decides", body: "If an answer really fits, that parent hears it in their next call. If not, the question goes to your team." },
];

const next = ["Olympiads, JEE, NEET and board exams", "Study habits and exam stress", "Choosing a subject or a course"];

/** The RAG story: what works now, and what we plan. The dashed card is not built yet and says so. */
export function Memory() {
  return (
    <section id="memory" className="on-light bg-wall px-5 pt-28 sm:px-8 lg:pt-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-3xl">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            It remembers what your team teaches it.
          </h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            After Bell’s memory uses RAG, retrieval-augmented generation: first find the right saved answer, then speak. So the
            facts come from your team, not from the AI’s imagination.
          </p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <article className="h-full rounded-[1.75rem] bg-white p-6 shadow-card sm:p-9">
              <p className="flex items-center gap-2 font-semibold text-blazer">
                <Search className="size-5" aria-hidden />
                Working today
              </p>
              <h3 className="mt-1 text-3xl font-bold leading-tight tracking-[-0.02em]">Answers it has learned</h3>
              <ol className="mt-6 space-y-5">
                {today.map(({ title, body }, index) => (
                  <li key={title} className="flex gap-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blazer font-display font-semibold text-sun-light">{index + 1}</span>
                    <div>
                      <h4 className="text-lg font-semibold leading-snug">{title}</h4>
                      <p className="mt-1 leading-relaxed text-ink-soft">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </article>
          </Reveal>

          <Reveal delay={0.12} className="lg:col-span-5">
            <article className="h-full rounded-[1.75rem] border-2 border-dashed border-blazer/40 p-6 sm:p-9">
              <p className="flex items-center gap-2 font-semibold text-blazer">
                <Library className="size-5" aria-hidden />
                Coming next
              </p>
              <h3 className="mt-1 text-3xl font-bold leading-tight tracking-[-0.02em]">Core Memory</h3>
              <p className="mt-4 text-lg leading-relaxed text-ink-soft">
                Parents ask hundreds of general questions. We plan one checked library of answers, shared by every institute and
                searched during the call.
              </p>
              <ul className="mt-5 space-y-2.5">
                {next.map((topic) => (
                  <li key={topic} className="flex gap-1.5">
                    <Dot className="size-6 shrink-0 text-blazer" aria-hidden />
                    {topic}
                  </li>
                ))}
              </ul>
              <p className="mt-6 border-t border-ink/15 pt-5 leading-relaxed text-ink-soft">
                Fees, results and other facts about your institute will still come only from what you approved.
              </p>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
