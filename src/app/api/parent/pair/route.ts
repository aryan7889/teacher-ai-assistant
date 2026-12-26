import { readPhone } from "@/lib/calls/parents";
import { pairPhone, PIN_ERROR } from "@/lib/voice/server/phone";

export async function POST(request: Request) {
  const { phone, pin } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const number = typeof phone === "string" ? readPhone(phone) : null;
  const paired = number && typeof pin === "string" && /^\d{4}$/.test(pin) ? pairPhone(number, pin) : null;
  return paired ? Response.json(paired) : Response.json({ error: PIN_ERROR }, { status: 401 });
}
