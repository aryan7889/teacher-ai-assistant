import { ArrowRight, Megaphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { NeedsYouList } from "@/components/home/needs-you";
import { RecordButton } from "@/components/home/record-button";
import { AppHeader } from "@/components/notes/app-header";
import { listNeedsYou, listUnfinished, type Unfinished } from "@/lib/home/home";
import { getInstitute } from "@/lib/institute/institute";
import { day } from "@/lib/notes/labels";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Home", robots: { index: false } };

const row = (item: Unfinished) =>
  item.kind === "recording" ? { href: routes.notes(item.id), title: item.todo, detail: `Recorded ${day(item.createdAt)}` }
  : item.kind === "messages" ? { href: routes.messages, title: `${item.count} school ${item.count === 1 ? "message" : "messages"} to approve`, detail: "Written, but not approved yet" }
  : item.kind === "enquiries" ? { href: `${routes.report}#enquiries`, title: `${item.count} new ${item.count === 1 ? "enquiry" : "enquiries"} to call back`, detail: "They asked the assistant about joining" }
  : { href: routes.calls, title: `${item.count} ${item.count === 1 ? "parent" : "parents"} waiting for a call`, detail: "Most urgent first" };

export default async function HomePage() {
  await connection();
  const unfinished = listUnfinished();
  const { approved, waiting } = getInstitute();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">How was class today?</h1>
        <p className="mt-3 text-lg text-ink-soft">Say each student’s name, then your feedback. You check every note before a parent hears it.</p>
        <div className="mt-7 grid gap-3 sm:grid-cols-[3fr_2fr]">
          <RecordButton />
          <Link href={routes.messages} className="flex min-h-20 items-center justify-center gap-3 rounded-3xl bg-white px-6 text-xl font-semibold shadow-card transition duration-300 ease-settle hover:bg-chalk active:scale-[0.99] sm:min-h-32">
            <Megaphone className="size-6 shrink-0" aria-hidden />
            Send a School Message
          </Link>
        </div>

        <NeedsYouList items={listNeedsYou()} />

        {unfinished.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-semibold tracking-tight">To finish</h2>
            <ul className="mt-4 divide-y divide-ink/10 overflow-hidden rounded-3xl bg-white shadow-card">
              {unfinished.map(row).map(({ href, title, detail }) => (
                <li key={href}>
                  <Link href={href} className="group flex min-h-16 items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-sun-light/50 sm:px-6">
                    <span>
                      <span className="block text-lg font-semibold">{title}</span>
                      <span className="text-ink-soft">{detail}</span>
                    </span>
                    <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Link href={routes.tests} className="group mt-12 flex min-h-16 items-center justify-between gap-4 rounded-3xl bg-white px-5 py-3.5 shadow-card transition hover:bg-sun-light/50 sm:px-6">
          <span>
            <span className="block text-lg font-semibold">Tests and marks</span>
            <span className="text-ink-soft">What the assistant tells parents about results and coming tests</span>
          </span>
          <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
        <Link href={routes.setup} className="group mt-4 flex min-h-16 items-center justify-between gap-4 rounded-3xl bg-white px-5 py-3.5 shadow-card transition hover:bg-sun-light/50 sm:px-6">
          <span>
            <span className="block text-lg font-semibold">Institute details</span>
            <span className="text-ink-soft">{waiting ? "A draft is waiting for you to approve it" : approved ? "Approved and in use" : "Tell the assistant your results, teachers, courses and fees"}</span>
          </span>
          <ArrowRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      </main>
    </div>
  );
}
