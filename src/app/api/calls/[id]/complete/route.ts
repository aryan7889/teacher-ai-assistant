import { after } from "next/server";
import { completeCall, type SpokenLine } from "@/lib/voice/server/results";
import { bearer, sessionCall } from "@/lib/voice/server/session";

const MAX_LINES = 300;
const MAX_CHARACTERS = 60_000;

function read(text: string): SpokenLine[] | null {
  if (text.length > MAX_CHARACTERS) return null;
  try {
    const { transcript } = JSON.parse(text);
    if (!Array.isArray(transcript) || transcript.length > MAX_LINES) return null;
    if (!transcript.every((line) => typeof line?.role === "string" && typeof line.content === "string")) return null;
    return transcript.map(({ role, content }) => ({ role, content: content.trim() })).filter((line) => line.content);
  } catch {
    return null;
  }
}

/** Answers at once, because the parent may be closing the page. The result is worked out afterwards. */
export async function POST(request: Request, { params }: RouteContext<"/api/calls/[id]/complete">) {
  const id = Number((await params).id);
  if (sessionCall(bearer(request)) !== id) return Response.json({ error: "This call has already ended." }, { status: 401 });
  const lines = read(await request.text());
  if (!lines) return Response.json({ error: "This conversation can’t be read." }, { status: 400 });
  after(() => completeCall(id, lines));
  return new Response(null, { status: 204 });
}
