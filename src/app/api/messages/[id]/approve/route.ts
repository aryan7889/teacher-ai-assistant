import { approveMessage } from "@/lib/messages/messages";

export async function POST(_request: Request, { params }: RouteContext<"/api/messages/[id]/approve">) {
  const message = approveMessage(Number((await params).id));
  return message ? Response.json(message) : Response.json({ error: "This message doesn’t exist." }, { status: 404 });
}
