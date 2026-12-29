import { BookOpenCheck, Languages, LockKeyhole, MessageCircleReply, Phone, ShieldCheck, UserRoundCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { Reveal } from "@/components/ui/reveal";
import { routes } from "@/lib/site";
import { CallBackVisual, DetailsVisual, LanguageVisual, LearnVisual, PrivateVisual, PromiseVisual } from "./coaching-visuals";
import { FeatureCards, type Feature } from "./feature-cards";

const features: Feature[] = [
  {
    title: "Answers from Your Details",
    description: "Speak or type your courses, fees, timings, teachers and results. Facts about your centre come only from what you approved.",
    icon: BookOpenCheck,
    visual: <DetailsVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "Your Team Knows Whom to Call",
    description: "Every enquiry arrives with a name, a number, a short summary and the questions still open.",
    icon: UserRoundCheck,
    visual: <CallBackVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "In Nine Languages",
    description: "New parents pick English, Hindi, Tamil, Bengali, Marathi or four more, and talk on your enquiry page. No app and no PIN.",
    icon: Languages,
    visual: <LanguageVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "Answer Once, Not Every Time",
    description: "Save your answer to a general question, and the assistant can use it in later calls.",
    icon: MessageCircleReply,
    visual: <LearnVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "No False Promises",
    description: "The assistant is told never to promise a discount, a seat or a rank, however often somebody asks.",
    icon: ShieldCheck,
    visual: <PromiseVisual />,
    span: "lg:col-span-6",
  },
  {
    title: "Your Current Students Too",
    description: "Teachers at your centre can send feedback and marks to parents, just like a school. New callers never hear them.",
    icon: LockKeyhole,
    visual: <PrivateVisual />,
    span: "lg:col-span-6",
  },
];

/** The coaching story, with the same cards as the school story above it. */
export function Coaching() {
  return (
    <section id="coaching" className="mb-20 rounded-[2.5rem] bg-blazer px-5 py-24 text-white sm:px-8 lg:mb-28 lg:py-32">
      <div className="mx-auto max-w-6xl">
        <Reveal className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h2 className="text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
              For coaching: every new parent gets an answer.
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
              Approve your details, share your enquiry page, and After Bell answers the same questions you hear all day.
            </p>
          </div>
          <ButtonLink href={routes.enquiry} className="shrink-0 self-start lg:self-end">
            <Phone className="size-5" aria-hidden />
            Try It as a Parent
          </ButtonLink>
        </Reveal>
        <FeatureCards features={features} />
      </div>
    </section>
  );
}
