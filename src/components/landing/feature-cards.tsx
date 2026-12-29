import type { LucideIcon } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

export type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
  visual: React.ReactNode;
  span: string;
};

/** The same cards for schools and for coaching centres, so that neither looks like an extra. */
export function FeatureCards({ features }: { features: Feature[] }) {
  return (
    <ul className="mt-14 grid grid-cols-1 gap-5 text-ink sm:grid-cols-2 lg:grid-cols-12">
      {features.map(({ title, description, icon: Icon, visual, span }, index) => (
        <li key={title} className={span}>
          <Reveal delay={(index % 2) * 0.12} className="h-full">
            <article className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-card transition duration-500 ease-settle hover:-translate-y-1.5 hover:shadow-lift">
              <div aria-hidden className="grid h-52 grid-cols-1 place-items-center overflow-hidden bg-[#e7ebee] px-6">
                {visual}
              </div>
              <div className="flex gap-4 p-6 sm:p-7">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blazer text-sun-light transition-colors duration-500 group-hover:bg-sun group-hover:text-ink">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-xl font-semibold leading-snug tracking-tight">{title}</h3>
                  <p className="mt-2 leading-relaxed text-ink-soft">{description}</p>
                </div>
              </div>
            </article>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
