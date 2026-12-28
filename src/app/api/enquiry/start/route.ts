import { readEnquiry, startEnquiry } from "@/lib/enquiries/enquiries";

const problem = (error: string, status: number) => Response.json({ error }, { status });

/** Public: there is no PIN, so the limits in `startEnquiry` protect the credits. */
export async function POST(request: Request) {
  const input = readEnquiry(await request.json().catch(() => null));
  if (typeof input === "string") return problem(input, 400);
  const result = startEnquiry(input);
  if (result === "closed") return problem("Enquiries are not open yet.", 409);
  if (result === "limit") return problem("The call limit for today has been reached. Please try again tomorrow, or use another number.", 429);
  if (result === "busy") return problem("All lines are busy. Please try again in a few minutes.", 503);
  if (result === "unready") return problem("Calling the assistant isn’t set up yet.", 503);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
