import { setHandled } from "@/lib/home/home";

export async function POST(request: Request) {
  const { kind, id, handled } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if ((kind !== "note" && kind !== "call") || !Number.isSafeInteger(id) || typeof handled !== "boolean") return Response.json({ error: "Send a note or a call, and whether it is handled." }, { status: 400 });
  return setHandled(kind, id as number, handled) ? Response.json({}) : Response.json({ error: "This isn’t in the list any more." }, { status: 404 });
}
