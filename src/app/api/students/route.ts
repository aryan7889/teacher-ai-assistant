import { addStudent } from "@/lib/notes/pipeline";
import { listStudents } from "@/lib/notes/store";
import { readStudent } from "@/lib/notes/student-input";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(listStudents());
}

export async function POST(request: Request) {
  const student = readStudent(await request.json().catch(() => null));
  if (!student) return Response.json({ error: "Type the student’s name, up to 60 characters." }, { status: 400 });
  const id = addStudent(student);
  if (id === null) return Response.json({ error: "You already have a student with this name." }, { status: 409 });
  return Response.json({ id }, { status: 201 });
}
