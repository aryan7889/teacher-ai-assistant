import { CircleCheck, ListOrdered, Mic, PhoneCall, type LucideIcon } from "lucide-react";

type Card = {
  title: string;
  icon: LucideIcon;
  /** Position, plus which breakpoints show it. */
  place: string;
  delay: number;
  body: React.ReactNode;
};

const steps = [
  { label: "Record", tone: "bg-sun" },
  { label: "Review", tone: "bg-sky" },
  { label: "Approve", tone: "bg-white/70" },
];

/** Invented students, in the order their parents would be called. */
const calls = [
  { when: "First", who: "Kabir, missed test again", tone: "bg-sun" },
  { when: "Next", who: "Aman, handwriting", tone: "bg-sky" },
  { when: "Later", who: "Riya, 18 out of 20", tone: "bg-white/70" },
];

const cards: Card[] = [
  {
    title: "Speak Once in Class",
    icon: Mic,
    place: "max-[359px]:hidden left-4 top-[6.5rem] sm:left-6 lg:left-[4%] lg:top-[12.5%] lg:w-60",
    delay: 0.9,
    body: (
      <>
        <p className="text-sm text-white/85">One note for each student</p>
        <div className="mt-2.5 flex gap-1">
          {steps.map(({ label, tone }) => (
            <div key={label} className="flex-1">
              <div className={`h-1.5 rounded-full ${tone}`} />
              <p className="mt-1.5 text-xs text-white/80">{label}</p>
            </div>
          ))}
        </div>
      </>
    ),
  },
  {
    title: "You Approve First",
    icon: CircleCheck,
    place: "hidden sm:block sm:left-6 sm:top-44 lg:left-[16%] lg:top-[29%] lg:w-56",
    delay: 1.15,
    body: <p className="text-sm text-white/85">No calls until you say yes</p>,
  },
  {
    title: "Smart Call List",
    icon: ListOrdered,
    place: "hidden sm:block sm:right-6 sm:top-44 lg:right-[4%] lg:top-[12.5%] lg:w-60",
    delay: 1.05,
    body: (
      <ul className="space-y-1.5 text-sm text-white/85">
        {calls.map(({ when, who, tone }) => (
          <li key={when} className="flex items-center gap-2">
            <span className={`size-2 shrink-0 rounded-full ${tone}`} aria-hidden />
            <span className="w-9 shrink-0 font-semibold text-white">{when}</span>
            <span className="text-xs">{who}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "AI Calls Parents",
    icon: PhoneCall,
    place: "hidden sm:block sm:right-6 sm:top-[15.5rem] lg:right-[14%] lg:top-[33%] lg:w-56",
    delay: 1.3,
    body: <p className="text-sm text-white/85">In the language they speak</p>,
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
