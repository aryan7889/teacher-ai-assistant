import { deleteTest, readTest, saveTest } from "@/lib/marks/marks";

const missing = () => Response.json({ error: "This test doesn’t exist any more." }, { status: 404 });

export async function PUT(request: Request, { params }: RouteContext<"/api/tests/[id]">) {
  const test = readTest(await request.json().catch(() => null));
  if (typeof test === "string") return Response.json({ error: test }, { status: 400 });
  const saved = saveTest(test, Number((await params).id));
  return saved ? Response.json(saved) : missing();
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/tests/[id]">) {
  return deleteTest(Number((await params).id)) ? Response.json({}) : missing();
}
