/** Answering a call. The session token works for that one call, and only its hash is stored. */
import { createHash, randomBytes } from "node:crypto";
import { linesInUse } from "../../calls/lines.ts";
import { languages, type Language } from "../../calls/parents.ts";
import { isTalking, markAnswered, openIncomingCall, releaseStale, ringingCall } from "../../calls/queue.ts";
import { MAX_LINES, maxCallSeconds, maxIncomingPerDay } from "../../calls/settings.ts";
import type { CallDirection } from "../../calls/types.ts";
import { one, transaction, type Row } from "../../db.ts";
import { instituteVariables } from "../../institute/institute.ts";
import { getCallFacts } from "../../marks/facts.ts";
import { practiceMode } from "../../notes/config.ts";
import { greeting, type CallKind } from "../greeting.ts";
import type { AgentSettings, CallEngine } from "../client/types.ts";

export type AnsweredCall = { sessionToken: string; direction: CallDirection; engine: CallEngine; maxSeconds: number; agent: AgentSettings };

export type { CallKind };
const agentSettings: Record<CallKind, string> = { outgoing: "SARVAM_OUTBOUND_APP_ID", incoming: "SARVAM_INBOUND_APP_ID", enquiry: "SARVAM_ENQUIRY_APP_ID" };

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const setting = (name: string) => process.env[name]?.trim() ?? "";
export const bearer = (request: Request) => request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? "";

/**
 * Real calls spend credits. REAL_CALLS=true tries one while recordings stay in practice mode.
 * It works only under `npm run dev`, because practice mode may have no teacher password.
 */
export const realCalls = () => !practiceMode() || (process.env.REAL_CALLS?.trim().toLowerCase() === "true" && process.env.NODE_ENV !== "production");

/** One agent calls parents, one answers them, and one answers enquiries. Null when a setting is missing. */
export function agentIds(kind: CallKind) {
  const appId = setting(agentSettings[kind]);
  const ids = { orgId: setting("SARVAM_ORG_ID"), workspaceId: setting("SARVAM_WORKSPACE_ID"), appId };
  return Object.values(ids).every(Boolean) ? ids : null;
}

export const callEngine = (): CallEngine => (realCalls() ? "voice_agents" : "mock");
export const idsFor = (kind: CallKind) => (realCalls() ? agentIds(kind) : { orgId: "", workspaceId: "", appId: "" });
export const newToken = () => randomBytes(32).toString("base64url");
/** Everything the agent is given for one call. An enquiry comes from somebody who is not a parent yet. */
export function agentFor(kind: CallKind, ids: { orgId: string; workspaceId: string; appId: string }, language: AgentSettings["language"], name: string, brief: string): AgentSettings {
  const institute = instituteVariables(language);
  return { ...ids, language, greeting: greeting(kind, language, name, institute.institute_name), variables: { guardian_name: name, call_brief: brief, ...institute } };
}

const answered = (sessionToken: string, direction: CallDirection, ids: { orgId: string; workspaceId: string; appId: string }, parent: Row, brief: string): AnsweredCall => ({
  sessionToken,
  direction,
  engine: callEngine(),
  maxSeconds: maxCallSeconds(),
  agent: agentFor(direction, ids, languages[parent.language as Language], String(parent.name), brief),
});

/**
 * missing: not this parent's call. over: it stopped ringing or another phone took it.
 * unready: real calls aren't set up. The phone then keeps ringing, so no try is wasted on it.
 */
export function answerCall(callJobId: number, guardianId: number, now = new Date()): AnsweredCall | "missing" | "over" | "unready" {
  const parent = one("SELECT g.* FROM call_jobs j JOIN guardians g ON g.id = j.guardian_id WHERE j.id = ? AND g.id = ?", callJobId, guardianId);
  if (!parent) return "missing";
  if (ringingCall(guardianId, now) !== callJobId) return "over";
  const ids = idsFor("outgoing");
  if (!ids) return "unready";

  const brief = getCallFacts(callJobId, now);
  const sessionToken = newToken();
  if (!markAnswered(callJobId, hashToken(sessionToken), now)) return "over";
  return answered(sessionToken, "outgoing", ids, parent, brief);
}

/** Starts a call from a parent whose PIN has just been checked. */
export function callIn(guardianId: number, now = new Date()): (AnsweredCall & { callJobId: number }) | "talking" | "busy" | "too_many" | "unready" {
  const ids = idsFor("incoming");
  if (!ids) return "unready";
  return transaction(() => {
    releaseStale(now);
    if (isTalking(guardianId)) return "talking";
    // Their own unfinished call ends when this one starts, so it takes no line.
    if (linesInUse(now, guardianId) >= MAX_LINES) return "busy";
    const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
    const calls = Number(one("SELECT count(*) AS n FROM call_jobs WHERE guardian_id = ? AND direction = 'incoming' AND started_at > ?", guardianId, dayAgo)!.n);
    if (realCalls() && calls >= maxIncomingPerDay()) return "too_many";
    const sessionToken = newToken();
    const callJobId = openIncomingCall(guardianId, hashToken(sessionToken), now);
    const parent = one("SELECT * FROM guardians WHERE id = ?", guardianId)!;
    return { callJobId, ...answered(sessionToken, "incoming", ids, parent, getCallFacts(callJobId, now)) };
  });
}

/** The call this token belongs to, while it is still going on. */
export function sessionCall(token: string): number | null {
  if (!token) return null;
  const row = one("SELECT id FROM call_jobs WHERE session_token_hash = ? AND status = 'in_call'", hashToken(token));
  return row ? Number(row.id) : null;
}
