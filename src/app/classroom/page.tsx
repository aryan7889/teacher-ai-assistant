import type { Metadata } from "next";
import { connection } from "next/server";
import { practiceMode } from "@/lib/notes/config";
import { Classroom } from "@/components/classroom/classroom";

export const metadata: Metadata = {
  title: "Record",
  description: "Record feedback for the whole class in one go.",
};

export default async function ClassroomPage() {
  await connection();
  return <Classroom practice={practiceMode()} />;
}
