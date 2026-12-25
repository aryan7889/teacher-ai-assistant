import { CalendarCheck, ListChecks, NotebookPen, TrendingUp, type LucideIcon } from "lucide-react";

type Card = {
  title: string;
  icon: LucideIcon;
  /** Position, plus which breakpoints show it. */
  place: string;
  delay: number;
  body: React.ReactNode;
};

const lesson = [
  { label: "Hook", minutes: 5, tone: "bg-sun" },
  { label: "Explore", minutes: 20, tone: "bg-sky" },
  { label: "Check", minutes: 10, tone: "bg-white/70" },
];

const cards: Card[] = [
  {
    title: "AI Lesson Planner",
    icon: NotebookPen,
    place: "max-[359px]:hidden left-4 top-[6.5rem] sm:left-6 lg:left-[4%] lg:top-[12.5%] lg:w-60",
    delay: 0.9,
    body: (
      <>
        <p className="text-sm text-white/85">Photosynthesis, Grade 7</p>
        <div className="mt-2.5 flex gap-1">
          {lesson.map(({ label, minutes, tone }) => (
            <div key={label} style={{ flexGrow: minutes, flexBasis: 34 }}>
              <div className={`h-1.5 rounded-full ${tone}`} />
              <p className="mt-1.5 text-xs text-white/80">{label}</p>
            </div>
          ))}
        </div>
      </>
    ),
  },
  {
    title: "Smart Quiz Generator",
    icon: ListChecks,
    place: "hidden sm:block sm:left-6 sm:top-44 lg:left-[16%] lg:top-[29%] lg:w-56",
    delay: 1.15,
    body: <p className="text-sm text-white/85">10 questions, 3 levels</p>,
  },
  {
    title: "Student Progress",
    icon: TrendingUp,
    place: "hidden sm:block sm:right-6 sm:top-44 lg:right-[4%] lg:top-[12.5%] lg:w-60",
    delay: 1.05,
    body: (
      <>
        <p className="text-sm text-white/85">Fractions, last six weeks</p>
        <svg viewBox="0 0 200 44" className="mt-2 w-full" aria-hidden>
          <path d="M3 37 L42 33 L81 35 L120 23 L159 18 L196 6 V44 H3Z" className="fill-sun/20" />
          <path
            d="M3 37 L42 33 L81 35 L120 23 L159 18 L196 6"
            className="fill-none stroke-sun"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="196" cy="6" r="4" className="fill-sun-light" />
        </svg>
      </>
    ),
  },
  {
    title: "Attendance Insights",
    icon: CalendarCheck,
    place: "hidden sm:block sm:right-6 sm:top-[15.5rem] lg:right-[14%] lg:top-[30%] lg:w-56",
    delay: 1.3,
    body: <p className="text-sm text-white/85">26 of 28 here this morning</p>,
  },
];

/** Product glimpses around the film. Below `lg` they shrink to labels so the teacher stays in view. */
export function FloatingCards() {
  return (
    <ul aria-label="What Teacher AI can do" className="contents">
      {cards.map(({ title, icon: Icon, place, delay, body }, index) => (
        <li key={title} className={`absolute z-10 ${place}`}>
          <div className="animate-rise" style={{ animationDelay: `${delay}s` }}>
            <div
              className="glass animate-drift rounded-2xl p-2.5 pr-3.5 text-white lg:p-4"
              style={{ animationDelay: `${index * -2.3}s` }}
            >
              <p className="flex items-center gap-2 text-sm font-semibold lg:text-[0.9375rem]">
                <Icon className="size-4 shrink-0 text-sun" aria-hidden />
                {title}
              </p>
              <div className="mt-1.5 hidden lg:block">{body}</div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
