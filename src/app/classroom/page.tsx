import type { Metadata } from "next";
import { Classroom } from "@/components/teacher/classroom";

export const metadata: Metadata = {
  title: "Classroom",
  description: "Talk with your AI teacher face to face.",
};

export default function ClassroomPage() {
  return <Classroom />;
}
