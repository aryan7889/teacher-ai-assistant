import { BellRing, History, ListOrdered, Mic, PhoneCall, UserRoundSearch, type LucideIcon } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { CallListVisual, MemoryVisual, NameVisual, NotesVisual, OneCallVisual, ParentVisual } from "./feature-visuals";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
  visual: React.ReactNode;
  span: string;
};

const features: Feature[] = [
  {
    title: "One Recording, Every Student",
    description: "Talk about the whole class in one go. After Bell writes a separate note for each student you mention.",
    icon: Mic,
    visual: <NotesVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "Unclear Names Come First",
    description: "Two students called Riya? You choose which one you meant before that note can be approved.",
    icon: UserRoundSearch,
    visual: <NameVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "Repeated Problems, Noticed",
    description: "Approved notes build up into a history, so a second missed test in a month stands out.",
    icon: History,
    visual: <MemoryVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "The Right Parent First",
    description: "Students who need attention go to the top of the call list. Good news follows later.",
    icon: ListOrdered,
    visual: <CallListVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "One Call per Parent",
    description: "Feedback, a school message, even news about two siblings: it all goes into a single call.",
    icon: PhoneCall,
    visual: <OneCallVisual />,
    span: "lg:col-span-6",
  },
  {
    title: "Parents Can Call In",
    description: "A parent enters a PIN and asks about their child. The answer comes from the notes you approved.",
    icon: BellRing,
    visual: <ParentVisual />,
    span: "lg:col-span-6",
  },
];

export function Features() {
  return (
    <section
      id="features"
      className="on-light relative z-10 -mt-10 scroll-mt-[-5rem] rounded-t-[2.5rem] bg-wall px-5 pb-28 pt-24 sm:px-8 lg:pb-36 lg:pt-32"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-3xl">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            The calls after school, handled.
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
            One recording in class, one review from you. After Bell does the calling and tells you who still needs you.
          </p>
        </Reveal>

        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
          {features.map(({ title, description, icon: Icon, visual, span }, index) => (
            <li key={title} className={span}>
              <Reveal delay={(index % 2) * 0.12} className="h-full">
                <article className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-card transition duration-500 ease-settle hover:-translate-y-1.5 hover:shadow-lift">
                  <div aria-hidden className="grid h-52 place-items-center overflow-hidden bg-[#e7ebee] px-6">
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
      </div>
    </section>
  );
}
