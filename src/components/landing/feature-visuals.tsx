/**
 * Small decorative scenes for the feature cards. Each reacts to its card's
 * hover through the parent `group`; the card copy carries the meaning.
 */
import { Check } from "lucide-react";

const move = "transition-all duration-500 ease-settle";

export function LessonVisual() {
  const blocks = [
    { time: "0 min", title: "Hook", detail: "Why are leaves green?", grow: 1, tone: "bg-sun-light" },
    { time: "5 min", title: "Explore", detail: "Leaf and light experiment", grow: 2.2, tone: "bg-white" },
    { time: "25 min", title: "Check", detail: "Exit ticket", grow: 1, tone: "bg-white" },
  ];
  return (
    <div className="flex w-full max-w-lg gap-2">
      {blocks.map(({ time, title, detail, grow, tone }, index) => (
        <div
          key={title}
          className={`min-w-0 basis-0 rounded-xl p-3 shadow-card group-hover:-translate-y-1.5 ${move} ${tone}`}
          style={{ flexGrow: grow, transitionDelay: `${index * 70}ms` }}
        >
          <p className="text-xs text-ink-soft">{time}</p>
          <p className="mt-4 font-display font-semibold">{title}</p>
          <p className="mt-0.5 text-xs leading-snug text-ink-soft">{detail}</p>
        </div>
      ))}
    </div>
  );
}

export function QuizVisual() {
  const options = ["Oxygen", "Carbon dioxide", "Nitrogen"];
  return (
    <div className="w-full max-w-72 rounded-2xl bg-white p-4 shadow-card">
      <p className="font-display text-sm font-semibold">Which gas do plants take in?</p>
      <div className="mt-3 space-y-1.5">
        {options.map((option) => {
          const correct = option === "Carbon dioxide";
          return (
            <div
              key={option}
              className={`flex items-center justify-between rounded-lg border border-ink/10 px-3 py-1.5 text-sm ${move} ${
                correct ? "group-hover:border-blazer group-hover:bg-blazer group-hover:text-white" : ""
              }`}
            >
              {option}
              {correct && <Check className={`size-4 scale-50 opacity-0 group-hover:scale-100 group-hover:opacity-100 ${move}`} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PerformanceVisual() {
  const topics = [
    { name: "Fractions", value: 86, tone: "bg-blazer" },
    { name: "Decimals", value: 72, tone: "bg-blazer" },
    { name: "Ratio", value: 41, tone: "bg-blush" },
    { name: "Angles", value: 78, tone: "bg-blazer" },
  ];
  return (
    <div className="w-full max-w-72 space-y-3">
      {topics.map(({ name, value, tone }, index) => (
        <div key={name} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-sm">
          <span>{name}</span>
          <span className="h-3 rounded-full bg-white">
            <span
              className={`block h-full origin-left scale-x-90 rounded-full group-hover:scale-x-100 ${move} ${tone}`}
              style={{ width: `${value}%`, transitionDelay: `${index * 60}ms` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

export function AttendanceVisual() {
  const absent = new Set([9, 20]);
  return (
    <div className="flex items-center gap-7">
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 28 }, (_, seat) => (
          <span
            key={seat}
            className={`h-6 w-7 rounded-md sm:w-9 ${move} ${
              absent.has(seat) ? "border-2 border-dashed border-blush" : "bg-white shadow-card group-hover:bg-sun"
            }`}
            style={{ transitionDelay: `${(seat % 7) * 35 + Math.floor(seat / 7) * 35}ms` }}
          />
        ))}
      </div>
      <p className="hidden text-sm leading-snug text-ink-soft md:block">
        <span className="block font-display text-4xl font-bold text-ink">26</span>
        of 28 present
      </p>
    </div>
  );
}

export function MaterialsVisual() {
  const sheets = [
    { name: "Handout", pose: "-rotate-6 -translate-x-20 group-hover:-rotate-12 group-hover:-translate-x-28", tone: "bg-sky/80" },
    { name: "Slides", pose: "rotate-6 translate-x-20 group-hover:rotate-12 group-hover:translate-x-28", tone: "bg-sun" },
    { name: "Worksheet", pose: "group-hover:-translate-y-2", tone: "bg-blazer" },
  ];
  return (
    <div className="relative h-36 w-28">
      {sheets.map(({ name, pose, tone }) => (
        <div key={name} className={`absolute inset-0 rounded-xl bg-white p-3 shadow-card ${move} ${pose}`}>
          <div className={`h-8 rounded-md ${tone}`} />
          <p className="mt-2 text-xs font-semibold">{name}</p>
          <div className="mt-2 space-y-1.5">
            <div className="h-1 rounded bg-ink/12" />
            <div className="h-1 rounded bg-ink/12" />
            <div className="h-1 w-2/3 rounded bg-ink/12" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PathsVisual() {
  const paths = [
    { d: "M20 80 C110 80 120 24 210 24 S290 24 330 24", y: 24, label: "Stretch", tone: "stroke-sun" },
    { d: "M20 80 H330", y: 80, label: "On track", tone: "stroke-blazer" },
    { d: "M20 80 C110 80 120 136 210 136 S290 136 330 136", y: 136, label: "Revisit", tone: "stroke-sky" },
  ];
  return (
    <svg viewBox="0 0 420 160" className="w-full max-w-md">
      {paths.map(({ d, y, label, tone }) => (
        <g key={label}>
          <path d={d} fill="none" strokeWidth="4" strokeLinecap="round" className={tone} opacity="0.3" />
          <path
            d={d}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            className={`${tone} [stroke-dashoffset:45] transition-all duration-1000 ease-settle group-hover:[stroke-dashoffset:0]`}
          />
          <circle cx="330" cy={y} r="7" strokeWidth="4" className={`fill-white ${tone}`} />
          <text x="348" y={y + 5} className="fill-ink text-[15px] font-medium">
            {label}
          </text>
        </g>
      ))}
      <circle cx="20" cy="80" r="10" className="fill-ink" />
    </svg>
  );
}
