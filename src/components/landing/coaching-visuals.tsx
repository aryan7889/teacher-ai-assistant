/**
 * Small decorative scenes for the coaching cards, in the style of the school ones.
 * The centre and the callers are invented; the details are the sample ones from the setup page.
 */
import { Check, Lock, Phone } from "lucide-react";

const move = "transition-all duration-500 ease-settle";
const asked = `w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5 shadow-card ${move} group-hover:-translate-y-1`;
const said = `ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-blazer px-4 py-2.5 text-white shadow-card delay-75 ${move} group-hover:-translate-y-1`;

function Talk({ question, answer, lang }: { question: string; answer: string; lang?: string }) {
  return (
    <div lang={lang} className="w-full max-w-md space-y-2.5 text-sm">
      <p className={asked}>{question}</p>
      <p className={said}>{answer}</p>
    </div>
  );
}

export function EnquiryVisual() {
  return <Talk question="What is the fee for Class 11?" answer="24,000 rupees a year, with at most 25 students in a batch. Shall I tell you about the teachers?" />;
}

export function DetailsVisual() {
  const details = [
    { label: "Fees", value: "24,000 rupees a year" },
    { label: "Timings", value: "Mon to Fri, 4 to 6 pm" },
    { label: "Batch size", value: "At most 25 students" },
  ];
  return (
    <div className="w-full max-w-md space-y-2">
      {details.map(({ label, value }, index) => (
        <div key={label} className={`flex items-center gap-3 rounded-xl bg-white p-2 pr-3 text-sm shadow-card ${move}`}>
          <span className="w-20 shrink-0 rounded-lg bg-sun-light py-1.5 text-center text-xs font-semibold">{label}</span>
          <span className="min-w-0 flex-1 truncate">{value}</span>
          <span className={`grid size-6 shrink-0 place-items-center rounded-full bg-ink/10 group-hover:bg-blazer group-hover:text-white ${move}`} style={{ transitionDelay: `${index * 90}ms` }}>
            <Check className="size-3.5" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function LanguageVisual() {
  return <Talk lang="hi" question="क्या फ्री ट्रायल क्लास मिलेगी?" answer="जी हाँ, पिछली मार्कशीट लेकर ऑफिस आइए।" />;
}

export function CallBackVisual() {
  return (
    <div className={`w-full max-w-72 rounded-2xl bg-white p-4 shadow-card group-hover:-translate-y-1 group-hover:shadow-lift ${move}`}>
      <div className="flex items-center gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full bg-blazer text-white group-hover:bg-sun group-hover:text-ink ${move}`}>
          <Phone className="size-4" />
        </span>
        <div>
          <p className="font-display font-semibold">Nisha Rao</p>
          <p className="text-xs text-ink-soft">Asked about Class 11 Science</p>
        </div>
      </div>
      <p className="mt-3 rounded-lg bg-sun-light px-3 py-2 text-sm">Can my child join mid-term?</p>
    </div>
  );
}

export function LearnVisual() {
  return (
    <div className="flex w-full max-w-md items-center justify-center gap-3 sm:gap-5">
      <div className="min-w-0 rounded-xl bg-white p-3.5 text-sm shadow-card">
        <p className="text-xs text-ink-soft">Your team answers once</p>
        <p className="mt-1 font-semibold">Yes, until the end of August.</p>
      </div>
      <svg viewBox="0 0 60 120" className="h-28 w-10 shrink-0" fill="none" strokeWidth="3" strokeLinecap="round">
        <path d="M2 60 C32 60 26 16 58 16 M2 60 H58 M2 60 C32 60 26 104 58 104" className="stroke-blazer/40" />
      </svg>
      <div className="space-y-2">
        {[0, 1, 2].map((call) => (
          <span key={call} className={`grid size-11 place-items-center rounded-full bg-blazer text-white shadow-card group-hover:bg-sun group-hover:text-ink ${move}`} style={{ transitionDelay: `${call * 90}ms` }}>
            <Phone className="size-4" />
          </span>
        ))}
      </div>
    </div>
  );
}

export function PromiseVisual() {
  return <Talk question="Can you guarantee a top rank?" answer="I can’t promise a rank. I can tell you about our tests and doubt classes." />;
}

export function PrivateVisual() {
  return (
    <div className="flex w-full max-w-sm items-stretch gap-3 text-sm">
      <div className={`flex-1 rounded-xl bg-white p-4 shadow-card group-hover:-translate-y-1 ${move}`}>
        <p className="font-display font-semibold">New callers</p>
        <p className="mt-1 text-xs leading-snug text-ink-soft">Courses, fees, teachers</p>
      </div>
      <div className={`flex-1 rounded-xl bg-blazer p-4 text-white shadow-card delay-75 group-hover:-translate-y-1 ${move}`}>
        <p className="flex items-center gap-1.5 font-display font-semibold">
          <Lock className="size-3.5 text-sun" />
          Your parents
        </p>
        <p className="mt-1 text-xs leading-snug text-white/85">Their own child’s notes and marks, with a PIN</p>
      </div>
    </div>
  );
}
