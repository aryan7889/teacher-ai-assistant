import { readPhone } from "@/lib/calls/parents";
import { checkPin, PIN_ERROR } from "@/lib/voice/server/phone";
import { callIn } from "@/lib/voice/server/session";

const problem = (error: string, status: number) => Response.json({ error }, { status });

/** A parent calls in. The PIN is asked for every time, because the answer holds what the teacher said about their child. */
export async function POST(request: Request) {
  const { phone, pin } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const number = typeof phone === "string" ? readPhone(phone) : null;
  const parent = number && typeof pin === "string" && /^\d{4}$/.test(pin) ? checkPin(number, pin) : null;
  if (!parent) return problem(PIN_ERROR, 401);
  const result = callIn(Number(parent.id));
  if (result === "talking") return problem("You are already on a call. End it first, or wait a few minutes and try again.", 409);
  if (result === "busy") return problem("All lines are busy. Please try again in a few minutes.", 503);
  if (result === "too_many") return problem("You have called many times today. Please try again tomorrow, or contact your child’s teacher.", 429);
  if (result === "unready") return problem("Calling the assistant isn’t set up yet.", 503);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
