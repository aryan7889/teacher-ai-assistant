import type { Metadata } from "next";
import { connection } from "next/server";
import { Messages } from "@/components/messages/messages";
import { AppHeader } from "@/components/notes/app-header";
import { parentOf } from "@/lib/calls/parents";
import { listMessages } from "@/lib/messages/messages";
import { practiceMode } from "@/lib/notes/config";
import { listStudents } from "@/lib/notes/store";

export const metadata: Metadata = { title: "School messages", robots: { index: false } };

export default async function MessagesPage() {
  await connection();
  const students = listStudents().map(({ id, name, className }) => ({ id, name, className, parentId: parentOf(id)?.id ?? null }));
  return (
    <div className="on-light min-h-svh">
      <AppHeader />
      <Messages students={students} sent={listMessages()} practice={practiceMode()} />
    </div>
  );
}
