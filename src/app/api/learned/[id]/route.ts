import { after } from "next/server";
import { changeLearned, readLearned, removeLearned } from "@/lib/learned/learned";
import { settleOthers } from "@/lib/learned/match";

const gone = () => Response.json({ error: "This answer isn’t saved any more." }, { status: 404 });

export async function PUT(request: Request, { params }: RouteContext<"/api/learned/[id]">) {
  const id = Number((await params).id);
  const input = readLearned(await request.json().catch(() => null));
  if (typeof input === "string") return Response.json({ error: input }, { status: 400 });
  if (!changeLearned(id, input)) return gone();
  after(() => settleOthers(id));
  return Response.json({});
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/learned/[id]">) {
  return removeLearned(Number((await params).id)) ? Response.json({}) : gone();
}
