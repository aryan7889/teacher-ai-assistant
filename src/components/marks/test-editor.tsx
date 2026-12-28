"use client";

import { Check, CircleAlert, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { primary, secondary } from "@/components/notes/review";
import { heldAt, kindNames, MAX_PARTS, percent, sum, today, type ClassTest, type TestInput, type TestKind } from "@/lib/marks/types";
import { day } from "@/lib/notes/labels";
import type { Student } from "@/lib/notes/types";
import { routes } from "@/lib/site";

const field = "mt-1.5 min-h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3";
const small = "min-h-11 w-20 rounded-xl border border-ink/25 bg-white px-3 text-center disabled:opacity-40";
type Row = { marks: string[]; absent: boolean };

/** Write a test, read it back, then approve it. Nothing is saved before that. */
export function TestEditor({ test, students }: { test: ClassTest | null; students: Student[] }) {
  const router = useRouter();
  const [name, setName] = useState(test?.name ?? "");
  const [subject, setSubject] = useState(test?.subject ?? "");
  const [kind, setKind] = useState<TestKind>(test?.kind ?? "chapter");
  const [heldOn, setHeldOn] = useState(test?.heldOn ?? today());
  const [startsAt, setStartsAt] = useState(test?.startsAt ?? "");
  const [parts, setParts] = useState(test?.parts.map((p) => ({ chapter: p.chapter, max: String(p.max) })) ?? [{ chapter: "", max: "20" }]);
  const [rows, setRows] = useState<Record<number, Row>>(() => Object.fromEntries(test?.results.map((r) => [r.studentId, { marks: r.marks?.map(String) ?? [], absent: !r.marks }]) ?? []));
  const [ready, setReady] = useState<TestInput | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const held = heldOn <= today();
  const rowOf = (id: number): Row => rows[id] ?? { marks: [], absent: false };
  const change = (id: number, next: Partial<Row>) => setRows((now) => ({ ...now, [id]: { ...rowOf(id), ...next } }));

  function check() {
    const results: TestInput["results"] = [];
    for (const student of held ? students : []) {
      const { marks, absent } = rowOf(student.id);
      const given = parts.map((_, i) => marks[i]?.trim() ?? "");
      if (absent) results.push({ studentId: student.id, marks: null });
      else if (given.some(Boolean)) {
        if (!given.every((mark, i) => mark && Number(mark) >= 0 && Number(mark) <= Number(parts[i].max))) return setProblem(`Check the marks of ${student.name}. Every chapter needs a number from 0 to its full marks.`);
        results.push({ studentId: student.id, marks: given.map(Number) });
      }
    }
    setProblem(null);
    setReady({ name: name.trim(), subject: subject.trim(), kind, heldOn, startsAt: startsAt || null, parts: parts.map((p) => ({ chapter: p.chapter.trim(), max: Number(p.max) })), results });
    scrollTo({ top: 0 });
  }

  async function send(method: "POST" | "PUT" | "DELETE") {
    setBusy(true);
    setProblem(null);
    const response = await fetch(test ? `/api/tests/${test.id}` : "/api/tests", { method, headers: { "Content-Type": "application/json" }, body: method === "DELETE" ? undefined : JSON.stringify(ready) }).catch(() => null);
    if (response?.ok) {
      router.push(routes.tests);
      router.refresh();
      return;
    }
    setBusy(false);
    setProblem((await response?.json().catch(() => null))?.error ?? "The app can’t be reached. Check that it is running, then try again.");
  }

  const alert = problem && <p role="alert" className="flex items-start gap-2 font-medium text-[#9c3522]"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{problem}</p>;

  if (ready) {
    const most = sum(ready.parts.map((p) => p.max));
    return (
      <section className="mt-8 grid gap-5 rounded-3xl bg-white p-5 shadow-card sm:p-7">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Is this right?</h2>
          <p className="mt-1 text-ink-soft">After you approve it, the assistant can tell each parent about their own child’s marks.</p>
        </div>
        <div className="text-lg leading-relaxed">
          <p className="font-semibold">{ready.subject}, {ready.name}</p>
          <p>{kindNames[ready.kind]}, {day(heldAt(ready))}{ready.startsAt && ` at ${ready.startsAt}`}</p>
          <p>{ready.parts.map((p) => `${p.chapter} (${p.max})`).join(", ")}</p>
        </div>
        {ready.results.length ? (
          <ul className="divide-y divide-ink/10 border-y border-ink/10">
            {ready.results.map(({ studentId, marks }) => (
              <li key={studentId} className="flex flex-wrap justify-between gap-x-6 py-2.5">
                <span className="font-semibold">{students.find((s) => s.id === studentId)?.name}</span>
                <span>{marks ? `${marks.join(" + ")}${marks.length > 1 ? ` = ${sum(marks)}` : ""} out of ${most}, ${percent(sum(marks), most)}%` : "Absent"}</span>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-2xl bg-sun-light/70 px-4 py-3">{held ? "No marks yet. Parents will hear that the marks aren’t ready." : "This test is still to come. Parents can ask when it is and which chapters are in it."}</p>}
        {alert}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => send(test ? "PUT" : "POST")} className={primary}><Check className="size-5" aria-hidden />{busy ? "Saving…" : "Approve"}</button>
          <button type="button" disabled={busy} onClick={() => { setProblem(null); setReady(null); }} className={secondary}>Change It</button>
        </div>
      </section>
    );
  }

  return (
    <form className="mt-8 grid gap-8 rounded-3xl bg-white p-5 shadow-card sm:p-7" onSubmit={(event) => { event.preventDefault(); check(); }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="font-semibold">Name of the test<input required maxLength={60} value={name} placeholder="Unit Test 3" onChange={(e) => setName(e.target.value)} className={`${field} font-normal`} /></label>
        <label className="font-semibold">Subject<input required maxLength={60} value={subject} placeholder="Maths" onChange={(e) => setSubject(e.target.value)} className={`${field} font-normal`} /></label>
        <label className="font-semibold">Date<input required type="date" value={heldOn} onChange={(e) => setHeldOn(e.target.value)} className={`${field} font-normal`} /></label>
        <label className="font-semibold">Time, if any<input type="time" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={`${field} font-normal`} /></label>
      </div>

      <fieldset>
        <legend className="text-xl font-semibold tracking-tight">What kind of test?</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(kindNames) as TestKind[]).map((key) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full border border-ink/25 px-5 font-semibold transition has-checked:border-ink has-checked:bg-sun-light">
              <input type="radio" name="kind" checked={kind === key} onChange={() => setKind(key)} className="size-4 accent-ink" />{kindNames[key]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xl font-semibold tracking-tight">Which chapters are in it?</legend>
        <ul className="mt-3 grid gap-3">
          {parts.map((part, i) => (
            <li key={i} className="flex items-end gap-2">
              <label className="min-w-0 flex-1 font-semibold">Chapter {i + 1}<input required maxLength={60} value={part.chapter} onChange={(e) => setParts(parts.map((p, at) => (at === i ? { ...p, chapter: e.target.value } : p)))} className={`${field} font-normal`} /></label>
              <label className="w-24 font-semibold">Full marks<input required type="number" min={1} max={500} value={part.max} onChange={(e) => setParts(parts.map((p, at) => (at === i ? { ...p, max: e.target.value } : p)))} className={`${field} font-normal`} /></label>
              <button type="button" disabled={parts.length === 1} aria-label={`Remove chapter ${i + 1}`} className="grid size-12 shrink-0 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30"
                onClick={() => {
                  setParts(parts.filter((_, at) => at !== i));
                  // The marks for this chapter go with it, so the others stay in their own column.
                  setRows(Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, { ...row, marks: parts.map((_, at) => row.marks[at] ?? "").filter((_, at) => at !== i) }])));
                }}><Trash2 className="size-5" aria-hidden /></button>
            </li>
          ))}
        </ul>
        {parts.length < MAX_PARTS && <button type="button" onClick={() => setParts([...parts, { chapter: "", max: "20" }])} className={`${secondary} mt-4`}><Plus className="size-5" aria-hidden />Add a Chapter</button>}
      </fieldset>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">Marks</h2>
        {held ? (
          <>
            <p className="mt-1 text-ink-soft">Leave a student empty if they weren’t part of this test, or if the marks aren’t ready.</p>
            <ul className="mt-3 divide-y divide-ink/10 border-y border-ink/10">
              {students.map((student) => {
                const row = rowOf(student.id);
                return (
                  <li key={student.id} className="flex flex-wrap items-end gap-x-4 gap-y-2 py-4">
                    <div className="w-full sm:w-40"><p className="font-semibold">{student.name}</p>{student.className && <p className="text-ink-soft">{student.className}</p>}</div>
                    {parts.map((part, i) => (
                      <label key={i} className="w-20 text-sm text-ink-soft"><span className="block truncate" title={part.chapter}>{part.chapter || `Chapter ${i + 1}`}</span>
                        <input type="number" min={0} max={part.max} step={0.5} disabled={row.absent} aria-label={`${student.name}, ${part.chapter || `chapter ${i + 1}`}, out of ${part.max}`} value={row.absent ? "" : row.marks[i] ?? ""} className={`${small} mt-1 text-base text-ink`}
                          onChange={(e) => change(student.id, { marks: parts.map((_, at) => (at === i ? e.target.value : row.marks[at] ?? "")) })} />
                      </label>
                    ))}
                    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={row.absent} aria-label={`${student.name} was absent`} onChange={(e) => change(student.id, { absent: e.target.checked })} className="size-5 accent-ink" />Absent</label>
                  </li>
                );
              })}
            </ul>
          </>
        ) : <p className="mt-1 text-ink-soft">You can add the marks from the day of the test.</p>}
      </section>

      {alert}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primary}>Check the Test</button>
        {test && (deleting
          ? <><button type="button" disabled={busy} onClick={() => send("DELETE")} className={`${secondary} text-[#9c3522]`}>Yes, Delete with All Marks</button><button type="button" onClick={() => setDeleting(false)} className={secondary}>Keep It</button></>
          : <button type="button" onClick={() => setDeleting(true)} className={secondary}><Trash2 className="size-5" aria-hidden />Delete</button>)}
      </div>
    </form>
  );
}
