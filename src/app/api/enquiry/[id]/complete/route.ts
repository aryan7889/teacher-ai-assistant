import { after } from "next/server";
import { checkEnquiry, completeEnquiry, sessionEnquiry } from "@/lib/enquiries/enquiries";
import { settleEnquiry } from "@/lib/learned/match";
import { bearer } from "@/lib/voice/server/session";
import { readTranscript } from "@/lib/voice/server/transcript";

export async function POST(request: Request, { params }: RouteContext<"/api/enquiry/[id]/complete">) {
  const id = Number((await params).id);
  if (sessionEnquiry(bearer(request)) !== id) return Response.json({ error: "This call has already ended." }, { status: 401 });
  const lines = readTranscript(await request.text());
  if (!lines) return Response.json({ error: "This conversation can’t be read." }, { status: 400 });
  // Saved first and read after the reply, so a slow or failed reading can't lose the enquiry.
  if (completeEnquiry(id, lines)) {
    after(async () => {
      await checkEnquiry(id);
      await settleEnquiry(id);
    });
  }
  return new Response(null, { status: 204 });
}
