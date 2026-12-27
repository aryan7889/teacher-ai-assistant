import type { Metadata } from "next";
import { connection } from "next/server";
import { Setup } from "@/components/institute/setup";
import { AppHeader } from "@/components/notes/app-header";
import { getInstitute } from "@/lib/institute/institute";
import { practiceMode } from "@/lib/notes/config";

export const metadata: Metadata = { title: "Institute details", robots: { index: false } };

export default async function SetupPage() {
  await connection();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <Setup saved={getInstitute()} practice={practiceMode()} />
    </div>
  );
}
