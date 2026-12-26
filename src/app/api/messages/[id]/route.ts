import { deleteDraft } from "@/lib/messages/messages";

export async function DELETE(_request: Request, { params }: RouteContext<"/api/messages/[id]">) {
  return deleteDraft(Number((await params).id)) ? Response.json({}) : Response.json({ error: "Only a message that isn’t approved yet can be deleted." }, { status: 409 });
}
