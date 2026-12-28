"use client";

import { Check, CircleAlert } from "lucide-react";
import { useState } from "react";
import { Speak } from "@/components/messages/speak";
import { primary, secondary } from "@/components/notes/review";
import { boxes, kindLabels, MAX_BOX, required, sampleDetails, type Box, type Institute, type InstituteDetails, type InstituteKind } from "@/lib/institute/types";

type Form = Omit<InstituteDetails, "kind"> & { kind: InstituteKind | null };

const empty: Form = { kind: null, name: "", timings: "", courses: "", fees: "", scholarships: "", admission: "", results: "", teachers: "", achievements: "", other: "", neverSay: "" };
const questions: Record<Box, { hint: string; speak: boolean }> = {
  name: { hint: "The name callers know.", speak: false },
  timings: { hint: "When are you open?", speak: true },
  courses: { hint: "Which courses, on which days, at what time?", speak: true },
  fees: { hint: "Type the exact amount for each course. Fees can’t be spoken, because a number could be misheard.", speak: false },
  scholarships: { hint: "Who can get one, and how?", speak: true },
  admission: { hint: "What should a new student do first?", speak: true },
  results: { hint: "Type last year’s results with the year and the number of students. Leave out students’ names.", speak: false },
  teachers: { hint: "Who teaches what, what did they study, where are they from, and how long have they taught?", speak: true },
  achievements: { hint: "Awards, olympiads, and how long you have been open.", speak: true },
  other: { hint: "Batch size, doubt classes, how often you hold tests, study material, transport.", speak: true },
  neverSay: { hint: "What must the assistant never talk about or promise?", speak: true },
};
const field = "mt-2 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3 text-lg leading-relaxed";
/** The zone is fixed so the server and the browser print the same day. */
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

export function Setup({ saved, practice }: { saved: Institute; practice: boolean }) {
  const [institute, setInstitute] = useState(saved);
  const [form, setForm] = useState<Form>(saved.draft ?? empty);
  const [editing, setEditing] = useState(!saved.draft);
  const [checked, setChecked] = useState(false);
  const [speaking, setSpeaking] = useState<Box | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { draft, approved, approvedAt, waiting } = institute;

  const put = (key: Box, change: (now: string) => string) => {
    setProblem(null);
    setForm((now) => ({ ...now, [key]: change(now[key]) }));
  };

  async function request(route: string, method: "GET" | "PUT" | "POST", body?: object) {
    const response = await fetch(route, { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (response?.ok && result) return { data: result as Institute };
    return { status: response?.status ?? 0, error: String(result?.error ?? "The app can’t be reached. Check that it is running, then try again.") };
  }
  function show(next: Institute) {
    setInstitute(next);
    if (next.draft) setForm(next.draft);
    setChecked(false);
    setEditing(!next.draft);
  }

  async function save() {
    setBusy(true);
    setProblem(null);
    const { data, error } = await request("/api/institute", "PUT", form);
    setBusy(false);
    if (!data) return setProblem(error);
    show(data);
    scrollTo({ top: 0 });
  }
  async function approve() {
    setBusy(true);
    setProblem(null);
    const { data, status, error } = await request("/api/institute/approve", "POST", draft!);
    // Somebody saved another text meanwhile, so show that one.
    const fresh = status === 409 ? (await request("/api/institute", "GET")).data : data;
    setBusy(false);
    if (fresh) show(fresh);
    if (error) setProblem(error);
  }

  const alert = problem && <p role="alert" className="mt-5 flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{problem}</p>;

  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Institute details</h1>
      <p className="mt-3 text-lg text-ink-soft">What the assistant may tell callers about you. Nothing is used until you approve it.</p>
      {draft && (
        <p role="status" className={`mt-6 rounded-2xl px-5 py-3.5 ${waiting ? "bg-white shadow-card" : "bg-sun-light/70"}`}>
          <strong className="font-semibold">{waiting ? "Draft, not used yet" : `In use since ${date(approvedAt!)}`}</strong>
          {waiting && approved && <span className="block text-ink-soft">The details you approved on {date(approvedAt!)} stay in use until you approve these.</span>}
        </p>
      )}

      {editing || !draft ? (
        <form
          className="mt-8 grid gap-8 rounded-3xl bg-white p-5 shadow-card sm:p-7"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset>
            <legend className="text-xl font-semibold tracking-tight">What are you?</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(kindLabels) as InstituteKind[]).map((kind) => (
                <label key={kind} className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full border border-ink/25 px-5 font-semibold transition has-checked:border-ink has-checked:bg-sun-light">
                  <input type="radio" name="kind" required checked={form.kind === kind} onChange={() => { setProblem(null); setForm((now) => ({ ...now, kind })); }} className="size-4 accent-ink" />
                  {kindLabels[kind]}
                </label>
              ))}
            </div>
            {practice && (
              <div className="mt-4">
                <button type="button" disabled={speaking !== null} onClick={() => { setProblem(null); setForm(sampleDetails); }} className={secondary}>Use Sample Details</button>
                <p className="mt-2 text-ink-soft">Practice mode: Speak gives a sample sentence, not your words.</p>
              </div>
            )}
          </fieldset>

          {boxes.map(({ key, label }) => {
            const { hint, speak } = questions[key];
            const needed = form.kind !== null && required[form.kind].includes(key);
            const over = form[key].length > MAX_BOX;
            const common = { id: `institute-${key}`, required: needed, "aria-describedby": `institute-${key}-hint`, "aria-invalid": over, value: form[key], className: field };
            return (
              <div key={key}>
                <label htmlFor={common.id} className="text-xl font-semibold tracking-tight">{label}{form.kind && !needed && <span className="text-base font-normal text-ink-soft"> (optional)</span>}</label>
                <p id={common["aria-describedby"]} className="mt-1 text-ink-soft">{hint}</p>
                {/* No maxLength: the browser would cut pasted text without saying so. */}
                {key === "name"
                  ? <input {...common} type="text" autoComplete="organization" onChange={(event) => put(key, () => event.target.value)} />
                  : <textarea {...common} rows={3} onChange={(event) => put(key, () => event.target.value)} />}
                <p className={`mt-1 ${over ? "font-medium text-[#9c3522]" : "text-ink-soft"}`}>{form[key].length} of {MAX_BOX} characters{over && ". Shorten it, so that nothing is cut off."}</p>
                {speak && (
                  <div className="mt-3">
                    <Speak
                      purpose="institute"
                      label={label}
                      disabled={speaking !== null && speaking !== key}
                      onBusy={(on) => setSpeaking((now) => (on ? key : now === key ? null : now))}
                      onText={(said) => put(key, (now) => `${now.trim()} ${said}`.trim())}
                      className="inline-flex min-h-12 items-center gap-2 rounded-full px-6 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60"
                    />
                  </div>
                )}
              </div>
            );
          })}

          <div>
            {alert && <div className="-mt-5 mb-4">{alert}</div>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy || speaking !== null} className={primary}>{busy ? "Saving…" : "Save Draft"}</button>
              {draft && <button type="button" disabled={busy || speaking !== null} onClick={() => { setProblem(null); show(institute); }} className={secondary}>Back without Saving</button>}
            </div>
          </div>
        </form>
      ) : (
        <section className="mt-8 rounded-3xl bg-white p-5 shadow-card sm:p-7">
          <h2 className="text-2xl font-semibold tracking-tight">{waiting ? "Read it back" : "What the assistant may say"}</h2>
          <Details details={draft} />
          {waiting && (
            <label className="mt-6 flex min-h-11 items-center gap-3 text-lg font-semibold">
              <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} className="size-5 shrink-0 accent-ink" />
              I checked every number
            </label>
          )}
          {alert}
          <div className="mt-5 flex flex-wrap gap-3">
            {waiting && <button type="button" disabled={busy || !checked} onClick={approve} className={primary}><Check className="size-5" aria-hidden />Approve</button>}
            <button type="button" disabled={busy} onClick={() => { setProblem(null); setEditing(true); }} className={secondary}>Change Details</button>
          </div>
        </section>
      )}

      {waiting && approved && (
        <details className="mt-8 rounded-3xl bg-white p-5 shadow-card sm:p-7">
          <summary className="min-h-11 cursor-pointer text-xl font-semibold tracking-tight">In use now</summary>
          <Details details={approved} />
        </details>
      )}
    </main>
  );
}

function Details({ details }: { details: InstituteDetails }) {
  return (
    <dl className="mt-4 grid gap-x-6 gap-y-1 text-lg leading-relaxed sm:grid-cols-[13rem_1fr] [&>dd]:mb-3 [&>dt]:font-semibold">
      <dt>Kind</dt><dd>{kindLabels[details.kind]}</dd>
      {boxes.map(({ key, label }) => (
        <div key={key} className="contents"><dt className="font-semibold">{label}</dt><dd className={`mb-3 break-words ${details[key] ? "" : "text-ink-soft"}`}>{details[key] || "Left empty. The assistant won’t know this."}</dd></div>
      ))}
    </dl>
  );
}
