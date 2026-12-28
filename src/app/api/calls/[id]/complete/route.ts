import { after } from "next/server";
import { settleCall } from "@/lib/learned/match";
import { completeCall } from "@/lib/voice/server/results";
import { bearer, sessionCall } from "@/lib/voice/server/session";
import { readTranscript } from "@/lib/voice/server/transcript";

/** Answers at once, because the parent may be closing the page. The result is worked out afterwards. */
export async function POST(request: Request, { params }: RouteContext<"/api/calls/[id]/complete">) {
  const id = Number((await params).id);
  if (sessionCall(bearer(request)) !== id) return Response.json({ error: "This call has already ended." }, { status: 401 });
  const lines = readTranscript(await request.text());
  if (!lines) return Response.json({ error: "This conversation can’t be read." }, { status: 400 });
  after(async () => {
    await completeCall(id, lines);
    await settleCall(id);
  });
  return new Response(null, { status: 204 });
}
