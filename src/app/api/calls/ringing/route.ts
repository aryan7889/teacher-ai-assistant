import { ringingCall } from "@/lib/calls/queue";
import { pairedParent } from "@/lib/voice/server/phone";
import { bearer } from "@/lib/voice/server/session";

/** Only the call's id. Nothing about the child is sent before the call is answered. */
export function GET(request: Request) {
  const guardianId = pairedParent(bearer(request));
  if (guardianId === null) return Response.json({ error: "Connect this phone again." }, { status: 401 });
  const callJobId = ringingCall(guardianId);
  return Response.json(callJobId === null ? null : { callJobId });
}
