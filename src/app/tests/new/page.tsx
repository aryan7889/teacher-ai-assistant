import type { Metadata } from "next";
import { connection } from "next/server";
import { TestEditor } from "@/components/marks/test-editor";
import { AppHeader } from "@/components/notes/app-header";
import { listStudents } from "@/lib/notes/store";

export const metadata: Metadata = { title: "Add a test", robots: { index: false } };

export default async function NewTestPage() {
  await connection();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">Add a test</h1>
        <TestEditor test={null} students={listStudents()} />
      </main>
    </div>
  );
}
