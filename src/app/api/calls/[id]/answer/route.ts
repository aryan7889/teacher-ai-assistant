import { pairedParent } from "@/lib/voice/server/phone";
import { answerCall, bearer } from "@/lib/voice/server/session";

const problem = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request, { params }: RouteContext<"/api/calls/[id]/answer">) {
  const guardianId = pairedParent(bearer(request));
  if (guardianId === null) return problem("Connect this phone again.", 401);
  const result = answerCall(Number((await params).id), guardianId);
  if (result === "missing") return problem("This call doesn’t exist.", 404);
  if (result === "over") return problem("This call has ended.", 409);
  if (result === "unready") return problem("Real calls aren’t set up yet.", 503);
  return Response.json(result);
}
