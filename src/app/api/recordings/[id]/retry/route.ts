import { after } from "next/server";
import { canRetry, process, view } from "@/lib/notes/pipeline";

export async function POST(_: Request, { params }: RouteContext<"/api/recordings/[id]/retry">) {
  const id = Number((await params).id);
  if (!canRetry(id)) return Response.json({ error: "This recording can’t be tried again." }, { status: 409 });
  const work = process(id);
  after(() => work);
  return Response.json(view(id));
}
