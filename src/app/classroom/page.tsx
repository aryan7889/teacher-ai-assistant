import type { Metadata } from "next";
import { Classroom } from "@/components/classroom/classroom";

export const metadata: Metadata = {
  title: "Record",
  description: "Record feedback for the whole class in one go.",
};

export default function ClassroomPage() {
  return <Classroom />;
}
