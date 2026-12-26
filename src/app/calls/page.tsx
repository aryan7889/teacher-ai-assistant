import type { Metadata } from "next";
import { connection } from "next/server";
import { CallList } from "@/components/calls/call-list";
import { AppHeader } from "@/components/notes/app-header";
import { listQueue } from "@/lib/calls/queue";

export const metadata: Metadata = { title: "Call list", robots: { index: false } };

export default async function CallsPage() {
  await connection();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <CallList initial={listQueue()} />
    </div>
  );
}
