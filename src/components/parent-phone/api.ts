/** Every request Parent Phone and the enquiry page make, and the pairing it keeps in this browser. */
import type { AnsweredCall } from "@/lib/voice/server/session";
import type { StartedEnquiry } from "@/lib/enquiries/enquiries";
import type { SpokenLine } from "@/lib/voice/server/transcript";

/** The number is kept so that only the PIN has to be typed to call in. Older pairings don't have it. */
export type Pairing = { phoneToken: string; guardianName: string; phone?: string };

const KEY = "after-bell-phone";

export function loadPairing(): Pairing | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof saved?.phoneToken === "string" && typeof saved.guardianName === "string" ? saved : null;
  } catch {
    return null;
  }
}

export function savePairing(pairing: Pairing | null) {
  try {
    if (pairing) localStorage.setItem(KEY, JSON.stringify(pairing));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so the phone stays connected only until the page is closed.
  }
}

/** `unpaired`: the token no longer works. Any other failure may pass, so the phone stays connected. */
export type Reply<T> = { ok: true; data: T } | { ok: false; unpaired: boolean; status: number; error: string | null };

async function send<T>(path: string, token: string | null, body?: object, method = "POST"): Promise<Reply<T>> {
  const response = await fetch(`/api/${path}`, {
    method,
    cache: "no-store",
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (response?.ok) return { ok: true, data };
  // The teacher password also answers 401, but that says nothing about this phone.
  const unpaired = response?.status === 401 && !response.headers.has("www-authenticate");
  return { ok: false, unpaired, status: response?.status ?? 0, error: data?.error ?? null };
}

export const pair = (phone: string, pin: string) => send<Pairing>("parent/pair", null, { phone, pin });
/** Calls the assistant. The PIN is asked for again, because it answers straight away. */
export const callIn = (phone: string, pin: string) => send<AnsweredCall & { callJobId: number }>("parent/login", null, { phone, pin });
export const ringing = (token: string) => send<{ callJobId: number } | null>("calls/ringing", token, undefined, "GET");
export const answer = (token: string, callJobId: number) => send<AnsweredCall>(`calls/${callJobId}/answer`, token);

export const startEnquiry = (name: string, phone: string, language: string) => send<StartedEnquiry>("enquiry/start", null, { name, phone, language });

/** `keepalive` lets it finish after the page has closed. A lost connection is tried again. */
export async function complete(sessionToken: string, id: number, transcript: SpokenLine[], kind: "calls" | "enquiry" = "calls") {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(`/api/${kind}/${id}/complete`, {
      method: "POST",
      keepalive: true,
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transcript }),
    }).catch(() => null);
    if (response && response.status < 500) return;
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}
