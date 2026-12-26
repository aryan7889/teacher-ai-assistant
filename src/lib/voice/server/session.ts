/** Answering a call. The session token works for that one call, and only its hash is stored. */
import { createHash, randomBytes } from "node:crypto";
import { getBrief } from "../../calls/brief.ts";
import { languages, type Language } from "../../calls/parents.ts";
import { markAnswered, ringingCall } from "../../calls/queue.ts";
import { maxCallSeconds } from "../../calls/settings.ts";
import { one } from "../../db.ts";
import { practiceMode } from "../../notes/config.ts";
import type { AgentSettings, CallEngine } from "../client/types.ts";

export type AnsweredCall = { sessionToken: string; engine: CallEngine; maxSeconds: number; agent: AgentSettings };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const setting = (name: string) => process.env[name]?.trim() ?? "";
export const bearer = (request: Request) => request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? "";

/**
 * Real calls spend credits. REAL_CALLS=true tries one while recordings stay in practice mode.
 * It works only under `npm run dev`, because practice mode may have no teacher password.
 */
export const realCalls = () => !practiceMode() || (process.env.REAL_CALLS?.trim().toLowerCase() === "true" && process.env.NODE_ENV !== "production");

/** Null when a setting is missing. */
export function agentIds() {
  const ids = { orgId: setting("SARVAM_ORG_ID"), workspaceId: setting("SARVAM_WORKSPACE_ID"), appId: setting("SARVAM_OUTBOUND_APP_ID") };
  return Object.values(ids).every(Boolean) ? ids : null;
}

/**
 * missing: not this parent's call. over: it stopped ringing or another phone took it.
 * unready: real calls aren't set up. The phone then keeps ringing, so no try is wasted on it.
 */
export function answerCall(callJobId: number, guardianId: number, now = new Date()): AnsweredCall | "missing" | "over" | "unready" {
  const parent = one("SELECT g.* FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id WHERE j.id = ? AND g.id = ?", callJobId, guardianId);
  if (!parent) return "missing";
  if (ringingCall(guardianId, now) !== callJobId) return "over";
  const ids = realCalls() ? agentIds() : { orgId: "", workspaceId: "", appId: "" };
  if (!ids) return "unready";

  const variables = { guardian_name: String(parent.name), call_brief: getBrief(callJobId, now) };
  const sessionToken = randomBytes(32).toString("base64url");
  if (!markAnswered(callJobId, hashToken(sessionToken), now)) return "over";
  return {
    sessionToken,
    engine: realCalls() ? "voice_agents" : "mock",
    maxSeconds: maxCallSeconds(),
    agent: { ...ids, language: languages[parent.language as Language], variables },
  };
}

/** The call this token belongs to, while it is still going on. */
export function sessionCall(token: string): number | null {
  if (!token) return null;
  const row = one("SELECT id FROM call_jobs WHERE session_token_hash = ? AND status = 'in_call'", hashToken(token));
  return row ? Number(row.id) : null;
}
