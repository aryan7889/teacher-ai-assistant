import { after } from "next/server";
import { hasQuestion, setKnown } from "@/lib/enquiries/enquiries";
import { readLearned } from "@/lib/learned/learned";
import { learn, settleOthers } from "@/lib/learned/match";

/** The team's answer to a question from an enquiry, for the next person who asks. */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = readLearned(body);
  if (typeof input === "string") return Response.json({ error: input }, { status: 400 });
  const enquiryId = Number(body.enquiryId);
  const asked = String(body.asked);
  if (!hasQuestion(enquiryId, asked)) return Response.json({ error: "This question isn’t in the list any more." }, { status: 404 });
  const { id, replaced } = await learn(input);
  setKnown(enquiryId, asked, id);
  after(() => settleOthers(id));
  return Response.json({ id, replaced }, { status: 201 });
}
