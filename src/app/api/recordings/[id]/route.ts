import { view } from "@/lib/notes/pipeline";

export async function GET(_: Request, { params }: RouteContext<"/api/recordings/[id]">) {
  const recording = view(Number((await params).id));
  return recording ? Response.json(recording) : Response.json({ error: "This recording doesn’t exist." }, { status: 404 });
}
