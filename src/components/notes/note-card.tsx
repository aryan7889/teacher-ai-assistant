"use client";

import { Check, CircleAlert, ArrowRightLeft, Pencil, Trash2, UserPlus } from "lucide-react";
import { useId, useState } from "react";
import { ParentPanel } from "@/components/parents/parent-panel";
import type { NoteView, Student } from "@/lib/notes/types";
import { tagLabel } from "@/lib/notes/labels";
import type { Send } from "./review";

const small = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-semibold transition duration-300 ease-settle active:scale-[0.98] disabled:opacity-60";
const outline = `${small} border border-ink/20 bg-white hover:border-ink/50`;
const solid = `${small} bg-ink text-white hover:bg-blazer`;
const field = "mt-1.5 w-full rounded-2xl border border-ink/25 bg-white px-4 py-3 leading-relaxed";

export function NoteCard({ note, students, send, busy, reload }: { note: NoteView; students: Student[]; send: Send; busy: boolean; reload: () => void }) {
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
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

      {(has("student") || moving) && !locked && (
        <PickStudent key={`pick-${note.quotes.length}`} note={note} students={students} change={async (body) => (await change(body)) && (setMoving(false), true)} busy={busy} close={moving ? () => setMoving(false) : undefined} />
      )}
      {student && !has("student") && note.status !== "teacher_only" && <ParentPanel key={`parent-${student.id}`} student={student} onSaved={reload} />}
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
              {!has("student") && !moving && <button type="button" disabled={busy} onClick={() => setMoving(true)} className={outline}><ArrowRightLeft className="size-4" aria-hidden />Move</button>}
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

/**
 * One tap for the likely students, a list of everyone else, or a student the app doesn't know yet.
 * With `close`, the note already has a student and the teacher is moving it to another.
 */
function PickStudent({ note, students, change, busy, close }: { note: NoteView; students: Student[]; change: (body: object) => Promise<boolean>; busy: boolean; close?: () => void }) {
  const [adding, setAdding] = useState(false);
  const [lines, setLines] = useState(() => note.quotes.map((_, i) => i));
  const id = useId();
  const likely = [...new Set([...note.candidates, ...(note.studentId === null ? [] : [note.studentId])])].filter((s) => !close || s !== note.studentId);
  const others = students.filter((s) => !likely.includes(s.id) && !(close && s.id === note.studentId));
  const label = (s?: Student) => (s?.className ? `${s.name}, ${s.className}` : s?.name);
  const give = (to: object) => change({ ...to, lines });
  const off = busy || !lines.length;
  return (
    <div className="mt-3 rounded-2xl bg-sun-light/60 px-4 py-3.5">
      <p className="font-semibold">{close ? "Who was this really about?" : likely.length ? "Which student did you mean?" : note.heardName ? `${note.heardName} isn’t in your student list yet.` : "Who was this about?"}</p>
      {note.quotes.length > 1 && (
        <fieldset disabled={busy} className="mt-3">
          <legend className="text-ink-soft">{close ? "Tick the words to move. The rest stay here." : "Untick any words that were about someone else. They stay in a separate note."}</legend>
          {note.quotes.map((quote, i) => (
            <label key={i} className="mt-1 flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={lines.includes(i)} onChange={(event) => setLines(event.target.checked ? [...lines, i] : lines.filter((n) => n !== i))} className="size-5 shrink-0 accent-ink" />
              <span>“{quote}”</span>
            </label>
          ))}
        </fieldset>
      )}
      {adding ? (
        <form
          className="mt-3 grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            give({ newStudent: { name: String(data.get("name")), className: String(data.get("className")) } });
          }}
        >
          <StudentFields id={id} name={close || likely.length ? "" : note.heardName} />
          <div className="flex gap-2">
            <button type="submit" disabled={off} className={solid}>{close ? "Add and Move" : "Add Student"}</button>
            <button type="button" onClick={() => setAdding(false)} className={outline}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {likely.map((studentId) => (
            <button key={studentId} type="button" disabled={off} onClick={() => give({ studentId })} className={solid}>{label(students.find((s) => s.id === studentId))}</button>
          ))}
          <button type="button" disabled={off} onClick={() => setAdding(true)} className={likely.length ? outline : solid}><UserPlus className="size-4" aria-hidden />Add as a New Student</button>
          <select aria-label="Another student" value="" disabled={off} onChange={(event) => give({ studentId: Number(event.target.value) })} className={`${outline} max-w-full`}>
            <option value="" disabled>{likely.length ? "Someone else" : "Choose from your list"}</option>
            {others.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
          </select>
          {close && <button type="button" onClick={close} className={`${small} hover:bg-ink/5`}>Cancel</button>}
        </div>
      )}
    </div>
  );
}

export function StudentFields({ id, name = "" }: { id: string; name?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-name`} className="font-semibold">Student’s full name</label>
        <input id={`${id}-name`} name="name" required maxLength={60} defaultValue={name} autoComplete="off" autoFocus className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-class`} className="font-semibold">Class, if it isn’t yours</label>
        <input id={`${id}-class`} name="className" maxLength={60} autoComplete="off" className={field} />
      </div>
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
