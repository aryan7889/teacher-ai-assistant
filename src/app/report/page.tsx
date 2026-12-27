import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { EnquiryList } from "@/components/enquiry/enquiry-list";
import { NeedsYouList } from "@/components/home/needs-you";
import { AppHeader } from "@/components/notes/app-header";
import { replyLabels } from "@/lib/calls/labels";
import { listEnquiries, listToCallBack, openInstitute } from "@/lib/enquiries/enquiries";
import { getReport, REPORT_DAYS } from "@/lib/report/report";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Report", robots: { index: false } };

const names = new Intl.ListFormat("en-IN", { type: "conjunction" });
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function ReportPage() {
  await connection();
  const { reached, notReached, waiting, needsYou, replies } = getReport();
  const counts = [["Reached", reached], ["Not reached", notReached], ["Still to call", waiting]] as const;
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Report</h1>
        <p className="mt-3 text-lg text-ink-soft">How the calls to parents went in the last {REPORT_DAYS} days.</p>
        <dl className="mt-7 grid grid-cols-3 divide-x divide-ink/10 rounded-3xl bg-white py-5 shadow-card">
          {counts.map(([label, count]) => (
            <div key={label} className="flex flex-col-reverse justify-end px-4 sm:px-6">
              <dt className="text-ink-soft">{label}</dt>
              <dd className="font-display text-4xl font-bold tabular-nums tracking-tight">{count}</dd>
            </div>
          ))}
        </dl>

        <NeedsYouList items={needsYou} />
        {(openInstitute() !== null || listEnquiries().length > 0) && <EnquiryList items={listToCallBack()} />}

        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight">What parents said</h2>
          {replies.length === 0 && (
            <p className="mt-1 text-ink-soft">No parent has replied yet. Start the calls from the <Link href={routes.calls} className="font-semibold text-blazer underline underline-offset-4">call list</Link>.</p>
          )}
          <ol className="mt-4 divide-y divide-ink/10 rounded-3xl bg-white shadow-card empty:hidden">
            {replies.map((reply) => (
              <li key={reply.callId} className="px-5 py-5 sm:px-6">
                <h3 className="text-xl font-semibold tracking-tight">{[`${reply.guardianName}${reply.incoming ? " called you" : ""}`, replyLabels[reply.replyType]].filter(Boolean).join(" · ")}</h3>
                <p className="text-ink-soft">{reply.students.length > 0 && <>Parent of {names.format(reply.students)}. </>}{when(reply.at)}</p>
                <p className="mt-1.5 text-lg leading-relaxed">{reply.summary}</p>
                {reply.readOn !== null && <Link href={routes.student(reply.readOn)} aria-label={`Read the call with ${reply.guardianName}`} className="inline-flex min-h-11 items-center font-semibold text-blazer underline underline-offset-4">Read the call</Link>}
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
