/** Shared by every call engine and Parent Phone. See docs/API_CONTRACTS.md before changing anything here. */

import type { LanguageName } from "../../languages.ts";

/** Which engine plays the call. The server decides, in its reply to `answer`. */
export type CallEngine = "mock" | "voice_agents";

export type AgentSettings = {
  orgId: string;
  workspaceId: string;
  appId: string;
  /** Sarvam's name for the language, not a code such as en-IN. */
  language: LanguageName;
  /** What the assistant says first. The screen shows it, because Sarvam sends no caption for it. */
  greeting: string;
  variables: {
    guardian_name: string;
    /** About this parent's own children. At most 150 words, so institute details are kept out of it. */
    call_brief: string;
    institute_name: string;
    /** The approved institute details, or a sentence that says there are none. */
    institute_info: string;
  };
};

export type Role = "bot" | "user";
export type CallState = "connecting" | "connected" | "ended";
/** agent: the assistant said goodbye. stopped: `stop()` was called. */
export type EndReason = "agent" | "stopped" | "time_limit" | "no_microphone" | "unavailable" | "failed";

/** What an engine may tell `startCall`. Anything it reports after the call has ended is ignored. */
export type EngineEvents = {
  connected(): void;
  said(role: Role, content: string): void;
  ended(reason: "agent" | "no_microphone" | "failed"): void;
};

/** direction picks the script of a practice call. A real agent knows which one it is. */
export type EngineInput = { /** Of the call or the enquiry. */ callJobId: number; sessionToken: string; agent: AgentSettings; direction?: "outgoing" | "incoming" | "enquiry" };
/** Starts the call and returns the function that hangs up. */
export type Engine = (input: EngineInput, events: EngineEvents) => () => void;
