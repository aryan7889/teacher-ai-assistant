import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AppHeader } from "@/components/notes/app-header";
import { listTests } from "@/lib/marks/marks";
import { heldAt, kindNames, today, type ClassTest } from "@/lib/marks/types";
import { day } from "@/lib/notes/labels";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Tests and marks", robots: { index: false } };

export default async function TestsPage() {
  await connection();
  const tests = listTests();
  const now = today();
  const status = ({ results, heldOn }: ClassTest) => (results.length ? `Marks of ${results.length} ${results.length === 1 ? "student" : "students"}` : heldOn >= now ? "Coming" : "Marks not entered yet");
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Tests and marks</h1>
        <p className="mt-3 text-lg text-ink-soft">The assistant answers parents’ questions from here: their own child’s marks, what changed, and which chapters are in the next test. The first tests are invented.</p>
        <Link href={routes.newTest} className="mt-6 inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white transition hover:bg-blazer">Add a Test</Link>
        <ul className="mt-8 divide-y divide-ink/10 overflow-hidden rounded-3xl bg-white shadow-card">
          {tests.map((test) => (
            <li key={test.id}>
              <Link href={routes.test(test.id)} className="group flex min-h-16 items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-sun-light/50 sm:px-6">
                <span>
                  <span className="block text-lg font-semibold">{test.subject}, {test.name}</span>
                  <span className="block text-ink-soft">{day(heldAt(test))} · {status(test)}</span>
                  <span className="block text-ink-soft">{kindNames[test.kind]}: {test.parts.map((p) => p.chapter).join(", ")}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            </li>
          ))}
          {!tests.length && <li className="px-5 py-4 sm:px-6">No tests yet.</li>}
        </ul>
      </main>
    </div>
  );
}
