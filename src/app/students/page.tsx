import { ArrowRight, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AddStudent } from "@/components/notes/add-student";
import { ParentPanel } from "@/components/parents/parent-panel";
import { parentOf } from "@/lib/calls/parents";
import { AppHeader } from "@/components/notes/app-header";
import { day, tagLabel } from "@/lib/notes/labels";
import { listApproved, listPersonal, listRecordings, listStudents } from "@/lib/notes/store";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Your class", robots: { index: false } };

/** Notes shown here for each student. The rest are on their own page. */
const LATEST = 2;

export default async function StudentsPage() {
  await connection();
  const students = listStudents();
  const approved = listApproved();
  const serious = listPersonal();
  const personal = serious.filter((note) => !note.handledAt);
  const handled = serious.filter((note) => note.handledAt);
  const waiting = listRecordings().filter((r) => r.status !== "approved");
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Your class</h1>
        <p className="mt-3 text-lg text-ink-soft">The latest feedback about each student. Open a student to see everything, with what their parent said. The first 8 students and their parents are invented for now.</p>
        <AddStudent />
        <Link href={routes.tests} className="mt-3 flex min-h-11 w-fit items-center gap-1.5 font-semibold text-blazer hover:text-ink">Tests and marks<ArrowRight className="size-4" aria-hidden /></Link>

        {personal.length > 0 && (
          <section className="mt-8 rounded-[2rem] bg-[#f8dfd8] p-5 sm:p-7">
            <h2 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight"><ShieldAlert className="size-6 shrink-0" aria-hidden />Handle personally</h2>
            <p className="mt-1">These never go into a call to a parent.</p>
            <ul className="mt-4 grid gap-4">
              {personal.map((note) => (
                <li key={note.id} className="rounded-3xl bg-white px-5 py-4 shadow-card">
                  <p className="font-semibold">{students.find((s) => s.id === note.studentId)?.name ?? (note.heardName ? `“${note.heardName}”` : "No name heard")}</p>
                  <p className="mt-0.5 text-lg leading-relaxed">{note.summary}</p>
                  {note.recordingId !== null && <Link href={routes.notes(note.recordingId)} className="inline-flex min-h-11 items-center font-semibold text-blazer underline underline-offset-4">Open the note from {day(note.createdAt)}</Link>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {handled.length > 0 && (
          <details className="mt-6">
            <summary className="min-h-11 w-fit cursor-pointer py-2.5 font-semibold">Handled by you ({handled.length})</summary>
            <ul className="mt-1 grid gap-3">
              {handled.map((note) => (
                <li key={note.id}>
                  <span className="font-semibold">{students.find((s) => s.id === note.studentId)?.name ?? (note.heardName ? `“${note.heardName}”` : "No name heard")}</span>, {day(note.createdAt)}: {note.summary}
                </li>
              ))}
            </ul>
          </details>
        )}

        {waiting.length > 0 && (
          <section className="mt-8">
            <h2 className="text-2xl font-semibold tracking-tight">Recordings to finish</h2>
            <ul className="mt-3 grid gap-2">
              {waiting.map((r) => (
                <li key={r.id}>
                  <Link href={routes.notes(r.id)} className="group flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-sun-light/70 px-5 font-semibold transition hover:bg-sun-light">
                    <span>{day(r.createdAt)}, recording {r.id}</span>
                    <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ul className="mt-10 border-t border-ink/15">
          {students.map((student) => {
            const notes = approved.filter((n) => n.studentId === student.id);
            return (
              <li key={student.id} className="grid gap-x-8 gap-y-3 border-b border-ink/15 py-6 sm:grid-cols-[12rem_1fr]">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight"><Link href={routes.student(student.id)} className="inline-flex min-h-11 items-center underline decoration-ink/25 underline-offset-4 hover:decoration-ink">{student.name}</Link></h2>
                  <p className="text-ink-soft">{student.className ?? (student.rollNo ? `Roll number ${student.rollNo}` : "Added by you")}</p>
                </div>
                <div>
                <ParentPanel student={student} parent={parentOf(student.id)} />
                {notes.length ? (
                  <ol className="mt-4 grid gap-4">
                    {notes.slice(0, LATEST).map((note) => (
                      <li key={note.id}>
                        <p className="text-sm font-medium text-ink-soft">{[day(note.createdAt), ...note.issueTags.filter((t) => t !== "other").map((t) => tagLabel(t))].join(" · ")}</p>
                        <p className="mt-0.5 text-lg leading-relaxed">{note.summary}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-4 text-ink-soft">No approved notes yet</p>
                )}
                <Link href={routes.student(student.id)} aria-label={`See ${student.name}’s timeline`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-blazer hover:text-ink">See the timeline<ArrowRight className="size-4" aria-hidden /></Link>
                </div>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
