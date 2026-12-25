import { approveClear, view } from "@/lib/notes/pipeline";

export async function POST(_: Request, { params }: RouteContext<"/api/recordings/[id]/approve">) {
  const id = Number((await params).id);
  if (!view(id)) return Response.json({ error: "This recording doesn’t exist." }, { status: 404 });
  approveClear(id);
  return Response.json(view(id));
}
