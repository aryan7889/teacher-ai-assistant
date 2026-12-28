import type { Metadata } from "next";
import { connection } from "next/server";
import { EnquiryCall } from "@/components/enquiry/enquiry";
import { Logo } from "@/components/ui/logo";
import { openInstitute } from "@/lib/enquiries/enquiries";
import { realCalls } from "@/lib/voice/server/session";

export const metadata: Metadata = { title: "Ask a question", robots: { index: false } };

/** Public. It shows only the institute's approved name. */
export default async function EnquiryPage() {
  await connection();
  const institute = openInstitute();
  if (institute) return <EnquiryCall institute={institute} real={realCalls()} />;
  return (
    <main className="min-h-svh bg-ink text-white">
      <div className="mx-auto flex h-svh max-w-md flex-col px-6 pb-8 pt-6">
        <Logo />
        <h1 className="my-auto text-4xl font-bold tracking-[-0.03em]">Enquiries are not open yet.</h1>
      </div>
    </main>
  );
}
