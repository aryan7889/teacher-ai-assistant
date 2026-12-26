import { resetPin } from "@/lib/calls/parents";

export async function POST(_request: Request, { params }: RouteContext<"/api/students/[id]/parent/pin">) {
  const result = resetPin(Number((await params).id));
  return result ? Response.json(result) : Response.json({ error: "This student has no parent saved." }, { status: 404 });
}
