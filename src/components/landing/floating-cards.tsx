import { AudioLines, Captions, GraduationCap, Mic, type LucideIcon } from "lucide-react";

type Card = {
  title: string;
  icon: LucideIcon;
  /** Position, plus which breakpoints show it. */
  place: string;
  delay: number;
  body: React.ReactNode;
};

const turn = [
  { label: "Listens", tone: "bg-sun" },
  { label: "Thinks", tone: "bg-sky" },
  { label: "Answers", tone: "bg-white/70" },
];

/** Bar heights for the voice drawing, loud in the middle of each word. */
const voice = [8, 16, 28, 38, 24, 10, 6, 18, 34, 42, 30, 14, 6, 12, 26, 36, 22, 10, 6, 14, 24, 12];

const cards: Card[] = [
  {
    title: "Live 3D Teacher",
    icon: GraduationCap,
    place: "max-[359px]:hidden left-4 top-[6.5rem] sm:left-6 lg:left-[4%] lg:top-[12.5%] lg:w-60",
    delay: 0.9,
    body: (
      <>
        <p className="text-sm text-white/85">Talk with her face to face</p>
        <div className="mt-2.5 flex gap-1">
          {turn.map(({ label, tone }) => (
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
    title: "Speak or Type",
    icon: Mic,
    place: "hidden sm:block sm:left-6 sm:top-44 lg:left-[16%] lg:top-[29%] lg:w-56",
    delay: 1.15,
    body: <p className="text-sm text-white/85">Ask your question either way</p>,
  },
  {
    title: "Real Lip Sync",
    icon: AudioLines,
    place: "hidden sm:block sm:right-6 sm:top-44 lg:right-[4%] lg:top-[12.5%] lg:w-60",
    delay: 1.05,
    body: (
      <>
        <p className="text-sm text-white/85">Her lips follow every word</p>
        <svg viewBox="0 0 200 44" className="mt-2 w-full" aria-hidden>
          {voice.map((height, index) => (
            <rect key={index} x={index * 9 + 3} y={22 - height / 2} width="4" height={height} rx="2" className="fill-sun" />
          ))}
        </svg>
      </>
    ),
  },
  {
    title: "Live Captions",
    icon: Captions,
    place: "hidden sm:block sm:right-6 sm:top-[15.5rem] lg:right-[14%] lg:top-[33%] lg:w-56",
    delay: 1.3,
    body: <p className="text-sm text-white/85">Read along as she speaks</p>,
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
