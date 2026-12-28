import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TestEditor } from "@/components/marks/test-editor";
import { AppHeader } from "@/components/notes/app-header";
import { getTest } from "@/lib/marks/marks";
import { listStudents } from "@/lib/notes/store";

export const metadata: Metadata = { title: "Test", robots: { index: false } };

export default async function TestPage({ params }: PageProps<"/tests/[id]">) {
  await connection();
  const test = getTest(Number((await params).id));
  if (!test) notFound();
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">{test.subject}, {test.name}</h1>
        <TestEditor key={test.id} test={test} students={listStudents()} />
      </main>
    </div>
  );
}
