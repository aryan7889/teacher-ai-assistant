"use client";

import { KeyRound, Phone, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { Language, Parent } from "@/lib/calls/parents";
import type { Student } from "@/lib/notes/types";

const languages: Record<Language, string> = { "en-IN": "English", "hi-IN": "Hindi" };
const small = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
const outline = `${small} border border-ink/20 bg-white hover:border-ink/50`;
const solid = `${small} bg-ink text-white hover:bg-blazer`;
const link = "inline-flex min-h-11 items-center font-semibold text-blazer underline underline-offset-4";
const field = "mt-1.5 min-h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3";
const names = new Intl.ListFormat("en-IN", { type: "conjunction" });

type Taken = { name: string; students: string[] };

/**
 * A student's parent. With `parent` (the class page) it can also be corrected or removed.
 * Without it (a note) there is only something to show when no parent is saved.
 */
export function ParentPanel({ student, parent, onSaved }: { student: Student; parent?: Parent | null; onSaved?: () => void }) {
  const [open, setOpen] = useState<"form" | "remove" | null>(null);
  const [saved, setSaved] = useState<{ name: string; pin: string | null } | null>(null);
  const [taken, setTaken] = useState<Taken | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const id = useId();

  async function send(method: "PUT" | "DELETE" | "POST", path = "", body?: object) {
    setBusy(true);
    setProblem(null);
    const response = await fetch(`/api/students/${student.id}/parent${path}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      // For a student with no parent, the same number may simply mean a brother or sister.
      if (result?.taken && !parent) return setTaken(result.taken);
      return setProblem(result?.error ?? "That wasn’t saved. Check that the app is running, then try again.");
    }
    setOpen(null);
    setTaken(null);
    setSaved(method === "DELETE" ? null : result);
    if (onSaved) onSaved();
    else router.refresh();
  }

  const pin = saved?.pin && (
    <div role="status" className="mt-3 rounded-2xl bg-sun-light/60 px-4 py-3.5">
      <p className="flex flex-wrap items-center gap-x-2 font-semibold"><KeyRound className="size-5 shrink-0" aria-hidden />PIN for {saved.name}: <span className="text-2xl tracking-[0.2em]">{saved.pin}</span></p>
      <p className="mt-1">Write it down and give it to them. They’ll need it to ask the assistant a question. It won’t be shown again.</p>
      <button type="button" onClick={() => setSaved(null)} className={`${outline} mt-3`}>I’ve Written It Down</button>
    </div>
  );
  const alert = problem && <p role="alert" className="mt-3 font-medium text-[#9c3522]">{problem}</p>;

  if (open === "form") {
    return (
      <form
        className="mt-3 rounded-2xl bg-sun-light/60 px-4 py-3.5"
        onChange={() => setTaken(null)}
        onSubmit={(event) => {
          event.preventDefault();
          const data = Object.fromEntries(new FormData(event.currentTarget));
          send("PUT", "", { ...data, sameParent: !!taken });
        }}
      >
        <p className="font-semibold">Parent of {student.name}</p>
        {parent && parent.students.length > 1 && <p className="mt-1">Also changes for {names.format(parent.students.filter((s) => s !== student.name))}.</p>}
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-name`} className="font-semibold">Parent’s name</label>
            <input id={`${id}-name`} name="name" required maxLength={60} defaultValue={parent?.name} autoComplete="off" autoFocus className={field} />
          </div>
          <div>
            <label htmlFor={`${id}-phone`} className="font-semibold">Mobile number</label>
            <input id={`${id}-phone`} name="phone" type="tel" inputMode="tel" required maxLength={20} defaultValue={parent?.phone} autoComplete="off" className={field} />
          </div>
          <div>
            <label htmlFor={`${id}-language`} className="font-semibold">Language for calls</label>
            <select id={`${id}-language`} name="language" defaultValue={parent?.language ?? "en-IN"} className={field}>
              {Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </div>
        </div>
        {taken && (
          <p role="alert" className="mt-4">
            <strong className="font-semibold">This number is already saved for {taken.name}{taken.students.length > 0 && `, parent of ${names.format(taken.students)}`}.</strong> If {student.name} is their child too, link them. If not, check the number.
          </p>
        )}
        {alert}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={solid}>{taken ? `Yes, Link ${taken.name}` : "Save Parent"}</button>
          <button type="button" onClick={() => { setOpen(null); setTaken(null); setProblem(null); }} className={outline}>Cancel</button>
        </div>
      </form>
    );
  }

  if (parent) {
    return (
      <div>
        <p className="flex flex-wrap items-center gap-x-2"><Phone className="size-4 shrink-0 text-ink-soft" aria-hidden /><span className="font-semibold">{parent.name}</span><span className="text-ink-soft">{parent.phone}, {languages[parent.language]}</span></p>
        {open === "remove" ? (
          <div className="mt-2 rounded-2xl bg-sun-light/60 px-4 py-3.5">
            <p><strong className="font-semibold">Remove {parent.name} from {student.name}?</strong> Nobody will be called about {student.name} until you add a parent again.</p>
            {alert}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => send("DELETE")} className={solid}>Remove Parent</button>
              <button type="button" onClick={() => { setOpen(null); setProblem(null); }} className={outline}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-5">
              <button type="button" disabled={busy} onClick={() => { setSaved(null); setOpen("form"); }} className={link}>Edit<span className="sr-only"> parent of {student.name}</span></button>
              <button type="button" disabled={busy} onClick={() => send("POST", "/pin")} className={link}>New PIN<span className="sr-only"> for {parent.name}</span></button>
              <button type="button" disabled={busy} onClick={() => { setSaved(null); setOpen("remove"); }} className={link}>Remove<span className="sr-only"> parent of {student.name}</span></button>
            </div>
            {alert}
            {pin}
          </>
        )}
      </div>
    );
  }

  if (student.hasParent) return pin || null;
  return (
    <div className="mt-1">
      <p className="text-ink-soft">No parent is saved for {student.name}, so nobody will be called.</p>
      <button type="button" onClick={() => setOpen("form")} className={`${outline} mt-2`}><UserPlus className="size-4" aria-hidden />Add Parent</button>
    </div>
  );
}
