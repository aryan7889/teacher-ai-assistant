/** Gets the address for one real call. The key is added here and never reaches the browser. */
import type { CallDirection } from "../../calls/types.ts";
import { one } from "../../db.ts";
import { sessionEnquiry } from "../../enquiries/enquiries.ts";
import { agentIds, realCalls, sessionCall, type CallKind } from "./session.ts";

const UPSTREAM = "https://apps.sarvam.ai/api/app-runtime/";
/** Enough to reconnect, too few to run up a bill with one token. */
const MAX_PER_CALL = 3;
const given = new Map<string, number>();

const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** Which agent this token may talk to. Null when its call has ended, or it was never ours. */
function kindOf(token: string): CallKind | null {
  const callJobId = sessionCall(token);
  if (callJobId !== null) return one("SELECT direction FROM call_jobs WHERE id = ?", callJobId)!.direction as CallDirection;
  return sessionEnquiry(token) === null ? null : "enquiry";
}

/** Passes on the one request the voice package makes, for a call that is going on, to our own agent. */
export async function signedAddress(token: string, path: string, query: URLSearchParams): Promise<Response> {
  const kind = kindOf(token);
  if (kind === null) return refuse("This call has ended.", 401);
  const ids = realCalls() ? agentIds(kind) : null;
  const ours = ids && `orgs/${ids.orgId}/workspaces/${ids.workspaceId}/apps/${ids.appId}/url`;
  if (!ours || path !== ours || query.get("interaction_type") !== "call") return refuse("Only the address of this call can be asked for.", 404);
  const key = process.env.SARVAM_VOICE_API_KEY?.trim();
  if (!key) {
    console.error("SARVAM_VOICE_API_KEY is missing. Voice Agents needs its own key.");
    return refuse("Real calls aren’t set up yet.", 503);
  }
  const count = (given.get(token) ?? 0) + 1;
  if (count > MAX_PER_CALL) return refuse("This call has been connected too many times.", 429);
  given.set(token, count);

  try {
    // Built from our own settings, so nothing the browser sends reaches Sarvam.
    const answer = await fetch(`${UPSTREAM}${ours}?interaction_type=call`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(15_000) });
    if (!answer.ok) {
      console.error(`Sarvam refused a call address with ${answer.status}`);
      return refuse("Sarvam couldn’t start the call.", answer.status);
    }
    const { url, reference_id } = await answer.json();
    return Response.json({ url, reference_id }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Sarvam couldn’t be reached for a call address");
    return refuse("Sarvam couldn’t be reached.", 502);
  }
}
