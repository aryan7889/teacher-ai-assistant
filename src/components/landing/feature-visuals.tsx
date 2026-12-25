/**
 * Small decorative scenes for the feature cards. Each reacts to its card's
 * hover through the parent `group`; the card copy carries the meaning.
 * Every student is invented.
 */
import { Check, Phone } from "lucide-react";

const move = "transition-all duration-500 ease-settle";

export function NotesVisual() {
  const notes = [
    { name: "Riya S.", detail: "18 out of 20", tone: "bg-white" },
    { name: "Kabir", detail: "Revise chapter 4", tone: "bg-sun-light" },
    { name: "Sara", detail: "Practise fractions", tone: "bg-white" },
  ];
  const voice = [6, 14, 22, 12, 18, 28, 16, 8, 20, 26, 14, 24, 10, 18, 8, 22, 28, 12, 18, 6];
  return (
    <div className="w-full max-w-lg">
      <div className="flex h-8 items-center justify-center gap-1.5">
        {voice.map((height, index) => (
          <span key={index} className={`w-1.5 rounded-full bg-blazer group-hover:scale-y-125 ${move}`} style={{ height, transitionDelay: `${index * 20}ms` }} />
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        {notes.map(({ name, detail, tone }, index) => (
          <div
            key={name}
            className={`min-w-0 flex-1 rounded-xl p-3 shadow-card group-hover:-translate-y-1.5 ${move} ${tone}`}
            style={{ transitionDelay: `${index * 70}ms` }}
          >
            <p className="font-display font-semibold">{name}</p>
            <p className="mt-1 text-xs leading-snug text-ink-soft">{detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NameVisual() {
  return (
    <div className="w-full max-w-72 rounded-2xl bg-white p-4 shadow-card">
      <p className="font-display text-sm font-semibold">Which Riya did you mean?</p>
      <div className="mt-3 space-y-1.5">
        {["Riya Sharma", "Riya Verma"].map((name, index) => (
          <div
            key={name}
            className={`flex items-center justify-between rounded-lg border border-ink/10 px-3 py-2 text-sm ${move} ${
              index === 0 ? "group-hover:border-blazer group-hover:bg-blazer group-hover:text-white" : ""
            }`}
          >
            {name}
            {index === 0 && <Check className={`size-4 scale-50 opacity-0 group-hover:scale-100 group-hover:opacity-100 ${move}`} />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MemoryVisual() {
  const history = [
    { when: "10 days ago", what: "Missed the test", again: false },
    { when: "Today", what: "Missed the test again", again: true },
  ];
  return (
    <div className="w-full max-w-72">
      <p className="font-display font-semibold">Kabir</p>
      <ol className="relative mt-3 space-y-3 before:absolute before:bottom-6 before:left-[0.4375rem] before:top-6 before:w-0.5 before:bg-blazer/30">
        {history.map(({ when, what, again }) => (
          <li key={when} className="relative flex items-center gap-3">
            <span className={`size-4 shrink-0 rounded-full border-[3px] border-white shadow-card ${move} ${again ? "bg-blush group-hover:scale-125" : "bg-blazer"}`} />
            <span className={`flex-1 rounded-xl bg-white px-3 py-2 text-sm shadow-card ${move} ${again ? "group-hover:translate-x-1" : ""}`}>
              <span className="block text-xs text-ink-soft">{when}</span>
              {what}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function CallListVisual() {
  const rows = [
    { when: "First", name: "Kabir", reason: "Missed test, 2nd time", tone: "bg-sun" },
    { when: "Next", name: "Aman", reason: "Handwriting", tone: "bg-sky/50" },
    { when: "Later", name: "Dev", reason: "Excellent week", tone: "bg-ink/10" },
  ];
  return (
    <div className="w-full max-w-md space-y-2">
      {rows.map(({ when, name, reason, tone }, index) => (
        <div
          key={name}
          className={`flex items-center gap-3 rounded-xl bg-white p-2 pr-4 text-sm shadow-card ${move} ${index === 0 ? "group-hover:-translate-y-1 group-hover:shadow-lift" : ""}`}
        >
          <span className={`w-14 shrink-0 rounded-lg py-1.5 text-center text-xs font-semibold ${tone}`}>{when}</span>
          <span className="font-semibold">{name}</span>
          <span className="ml-auto text-right text-xs text-ink-soft">{reason}</span>
        </div>
      ))}
    </div>
  );
}

export function OneCallVisual() {
  const items = ["Sara\u2019s feedback", "Dev\u2019s feedback", "School message"];
  return (
    <div className="flex w-full max-w-md items-center justify-center gap-4 sm:gap-6">
      <div className="space-y-2">
        {items.map((item, index) => (
          <p
            key={item}
            className={`rounded-xl bg-white px-3.5 py-2 text-sm shadow-card group-hover:translate-x-2 ${move}`}
            style={{ transitionDelay: `${index * 60}ms` }}
          >
            {item}
          </p>
        ))}
      </div>
      <svg viewBox="0 0 60 120" className="h-28 w-12 shrink-0" fill="none" strokeWidth="3" strokeLinecap="round">
        <path d="M2 16 C34 16 28 60 58 60 M2 60 H58 M2 104 C34 104 28 60 58 60" className="stroke-blazer/40" />
      </svg>
      <span className={`grid size-16 shrink-0 place-items-center rounded-full bg-blazer text-white shadow-card group-hover:scale-110 group-hover:bg-sun group-hover:text-ink ${move}`}>
        <Phone className="size-7" />
      </span>
    </div>
  );
}

export function ParentVisual() {
  return (
    <div className="w-full max-w-sm space-y-2.5 text-sm">
      <p className={`w-fit max-w-[80%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5 shadow-card ${move} group-hover:-translate-y-1`}>
        How did Aman do this week?
      </p>
      <p className={`ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-blazer px-4 py-2.5 text-white shadow-card delay-75 ${move} group-hover:-translate-y-1`}>
        Good effort. His teacher suggests more practice with handwriting.
      </p>
    </div>
  );
}
