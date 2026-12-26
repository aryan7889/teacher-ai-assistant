"use client";

import { Check, CircleAlert, Pencil, Trash2, UserPlus } from "lucide-react";
import { useId, useState } from "react";
import type { NoteView, Student } from "@/lib/notes/types";
import { tagLabel } from "@/lib/notes/labels";
import type { Send } from "./review";

const small = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
const outline = `${small} border border-ink/20 bg-white hover:border-ink/50`;
const solid = `${small} bg-ink text-white hover:bg-blazer`;
const field = "mt-1.5 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3 leading-relaxed";

export function NoteCard({ note, students, send, busy }: { note: NoteView; students: Student[]; send: Send; busy: boolean }) {
  const [editing, setEditing] = useState(false);
  const change = (body: object) => send(`/api/notes/${note.id}`, "PATCH", body);
  const student = students.find((s) => s.id === note.studentId);
  const locked = note.status === "approved";
  const has = (reason: NoteView["reasons"][number]) => note.reasons.includes(reason);
  const tags = note.issueTags.filter((tag) => tag !== "other");

  return (
    <li className="rounded-3xl bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-xl font-semibold tracking-tight">{student && !has("student") ? student.name : note.heardName ? `“${note.heardName}”` : "No name heard"}</h3>
        {tags.map((tag) => (
          <span key={tag} className={`rounded-full px-3 py-1 text-sm font-medium ${note.repeats.some((r) => r.tag === tag) ? "bg-sun-light" : "bg-ink/[0.07]"}`}>{tagLabel(tag, note.repeats)}</span>
        ))}
        {locked && <span className="flex items-center gap-1.5 text-sm font-semibold text-[#2c6b46]"><Check className="size-4" aria-hidden />Approved</span>}
      </div>

      {has("student") && <PickStudent note={note} students={students} change={change} busy={busy} />}
      {student && !has("student") && !student.hasParent && note.status !== "teacher_only" && <p className="mt-1 text-ink-soft">No parent is saved for {student.name}, so nobody will be called about this note.</p>}
      {has("other_name") && <Warning>This names another child: {note.otherNames.join(", ")}. Edit the note to take the name out.</Warning>}
      {has("unsupported") && (
        <Warning>
          This may say more than you did. Compare it with your words, then edit it or keep it.
          <button type="button" disabled={busy} onClick={() => change({ textSure: true })} className={`${outline} mt-3`}>It’s Right, Keep It</button>
        </Warning>
      )}

      {editing ? (
        <Edit note={note} busy={busy} close={() => setEditing(false)} save={async (body) => (await change(body)) && setEditing(false)} />
      ) : (
        <>
          <p className="mt-3 text-lg leading-relaxed">{note.summary}</p>
          <Points label="Going well" items={note.strengths} />
          <Points label="To work on" items={note.improvements} />
          <div className="mt-4 border-l-2 border-sun pl-4 text-ink-soft">
            <p className="text-sm font-medium">You said</p>
            {note.quotes.map((quote, i) => <blockquote key={i}>“{quote}”</blockquote>)}
          </div>
          {!locked && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => setEditing(true)} className={outline}><Pencil className="size-4" aria-hidden />Edit</button>
              <button type="button" disabled={busy} onClick={() => change({ removed: true })} className={`${small} hover:bg-ink/5`}><Trash2 className="size-4" aria-hidden />Remove</button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-3 flex gap-2.5 rounded-2xl bg-sun-light/60 px-4 py-3">
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

function Points({ label, items }: { label: string; items: string[] }) {
  return items.length > 0 && <p className="mt-1.5"><span className="font-semibold">{label}:</span> {items.join("; ")}</p>;
}

/** One tap for the likely students, a list of everyone else, or a student the app doesn't know yet. */
function PickStudent({ note, students, change, busy }: { note: NoteView; students: Student[]; change: (body: object) => Promise<boolean>; busy: boolean }) {
  const [adding, setAdding] = useState(false);
  const id = useId();
  const likely = [...new Set([...note.candidates, ...(note.studentId === null ? [] : [note.studentId])])];
  const others = students.filter((s) => !likely.includes(s.id));
  const label = (s?: Student) => (s?.className ? `${s.name}, ${s.className}` : s?.name);
  return (
    <div className="mt-3 rounded-2xl bg-sun-light/60 px-4 py-3.5">
      <p className="font-semibold">{likely.length ? "Which student did you mean?" : note.heardName ? `${note.heardName} isn’t in your student list yet.` : "Who was this about?"}</p>
      {adding ? (
        <form
          className="mt-3 grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            change({ newStudent: { name: String(data.get("name")), className: String(data.get("className")) } });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-name`} className="font-semibold">Student’s full name</label>
              <input id={`${id}-name`} name="name" required maxLength={60} defaultValue={note.heardName} autoComplete="off" autoFocus className={field} />
            </div>
            <div>
              <label htmlFor={`${id}-class`} className="font-semibold">Class, if it isn’t yours</label>
              <input id={`${id}-class`} name="className" maxLength={60} autoComplete="off" className={field} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={solid}>Add Student</button>
            <button type="button" onClick={() => setAdding(false)} className={outline}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {likely.map((studentId) => (
            <button key={studentId} type="button" disabled={busy} onClick={() => change({ studentId })} className={solid}>{label(students.find((s) => s.id === studentId))}</button>
          ))}
          <button type="button" disabled={busy} onClick={() => setAdding(true)} className={likely.length ? outline : solid}><UserPlus className="size-4" aria-hidden />Add as a New Student</button>
          <select aria-label="Another student" value="" disabled={busy} onChange={(event) => change({ studentId: Number(event.target.value) })} className={`${outline} max-w-full`}>
            <option value="" disabled>{likely.length ? "Someone else" : "Choose from your list"}</option>
            {others.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

function Edit({ note, busy, close, save }: { note: NoteView; busy: boolean; close: () => void; save: (body: object) => void }) {
  const id = useId();
  const lines = (value: FormDataEntryValue | null) => String(value ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <form
      className="mt-3 grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        save({ summary: String(data.get("summary")), strengths: lines(data.get("strengths")), improvements: lines(data.get("improvements")) });
      }}
    >
      <div>
        <label htmlFor={`${id}-summary`} className="font-semibold">Note</label>
        <textarea id={`${id}-summary`} name="summary" required maxLength={600} rows={3} defaultValue={note.summary} autoFocus className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-strengths`} className="font-semibold">Going well, one per line</label>
          <textarea id={`${id}-strengths`} name="strengths" maxLength={600} rows={2} defaultValue={note.strengths.join("\n")} className={field} />
        </div>
        <div>
          <label htmlFor={`${id}-improvements`} className="font-semibold">To work on, one per line</label>
          <textarea id={`${id}-improvements`} name="improvements" maxLength={600} rows={2} defaultValue={note.improvements.join("\n")} className={field} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={solid}>Save Note</button>
        <button type="button" onClick={close} className={outline}>Cancel</button>
      </div>
    </form>
  );
}
