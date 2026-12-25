import {
  CalendarCheck,
  ChartNoAxesColumn,
  Files,
  ListChecks,
  NotebookPen,
  Route,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import {
  AttendanceVisual,
  LessonVisual,
  MaterialsVisual,
  PathsVisual,
  PerformanceVisual,
  QuizVisual,
} from "./feature-visuals";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
  visual: React.ReactNode;
  span: string;
};

const features: Feature[] = [
  {
    title: "AI Lesson Planning",
    description: "Name the topic and the grade. Get a timed plan with objectives, activities and a check at the end.",
    icon: NotebookPen,
    visual: <LessonVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "Automatic Quiz Generation",
    description: "Turn any lesson into questions at the level you choose, with the answer key done.",
    icon: ListChecks,
    visual: <QuizVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "Student Performance Analysis",
    description: "See which topics have landed and which need another pass before the test.",
    icon: ChartNoAxesColumn,
    visual: <PerformanceVisual />,
    span: "lg:col-span-5",
  },
  {
    title: "Smart Attendance Management",
    description: "Mark the room in seconds and notice absence patterns while there is still time to help.",
    icon: CalendarCheck,
    visual: <AttendanceVisual />,
    span: "lg:col-span-7",
  },
  {
    title: "Teaching Material Generation",
    description: "Worksheets, slides and handouts that match the plan you already made.",
    icon: Files,
    visual: <MaterialsVisual />,
    span: "lg:col-span-6",
  },
  {
    title: "Personalized Learning Assistance",
    description: "Suggest the right next step for each student, whether they are catching up or racing ahead.",
    icon: Route,
    visual: <PathsVisual />,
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
            The work around teaching, handled.
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
            Planning, marking, registers, worksheets. Teacher AI drafts it, you make it yours.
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
