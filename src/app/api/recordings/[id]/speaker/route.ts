import { after } from "next/server";
import { chooseTeacher, process, view } from "@/lib/notes/pipeline";

export async function POST(request: Request, { params }: RouteContext<"/api/recordings/[id]/speaker">) {
  const id = Number((await params).id);
  const body = await request.json().catch(() => null);
  if (!chooseTeacher(id, String(body?.speaker))) return Response.json({ error: "Choose one of the voices in this recording." }, { status: 409 });
  const work = process(id);
  after(() => work);
  return Response.json(view(id));
}
