import { getTimeline } from "@/lib/students/timeline";

export async function GET(_request: Request, { params }: RouteContext<"/api/students/[id]">) {
  const timeline = getTimeline(Number((await params).id));
  return timeline ? Response.json(timeline) : Response.json({ error: "This student doesn’t exist." }, { status: 404 });
}
