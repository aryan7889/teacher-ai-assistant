import { createMessage, readMessage } from "@/lib/messages/messages";

export async function POST(request: Request) {
  const message = readMessage(await request.json().catch(() => null));
  if (typeof message === "string") return Response.json({ error: message }, { status: 400 });
  return Response.json(createMessage(message), { status: 201 });
}
