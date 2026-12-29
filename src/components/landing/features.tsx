import { BellRing, History, ListOrdered, Mic, PhoneCall, UserRoundSearch } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { FeatureCards, type Feature } from "./feature-cards";
import { CallListVisual, MemoryVisual, NameVisual, NotesVisual, OneCallVisual, ParentVisual } from "./feature-visuals";
import { Services } from "./services";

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
      <Services />

      <div id="schools" className="mx-auto mt-24 max-w-6xl lg:mt-32">
        <Reveal className="max-w-3xl">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
            For schools: every parent hears from you.
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
            One recording in class, one review from you. After Bell does the calling and tells you who still needs you.
          </p>
        </Reveal>
        <FeatureCards features={features} />
      </div>
    </section>
  );
}
