import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/notes/app-header";
import { Review } from "@/components/notes/review";
import { view } from "@/lib/notes/pipeline";

export const metadata: Metadata = { title: "Review notes", robots: { index: false } };

export default async function NotesPage({ params }: PageProps<"/notes/[id]">) {
  await connection();
  const recording = view(Number((await params).id));
  if (!recording) notFound();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <Review initial={recording} />
    </div>
  );
}
