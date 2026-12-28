/** The one way to make a call in the browser. Parent Phone never needs to know which engine is used. */
import { mockEngine } from "./mock.ts";
import type { CallEngine, CallState, EndReason, Engine, EngineInput, Role } from "./types.ts";
import { voiceAgentsEngine } from "./voice-agents.ts";

const engines: Record<CallEngine, Engine> = { mock: mockEngine, voice_agents: voiceAgentsEngine };

export type StartCallOptions = EngineInput & {
  engine: CallEngine;
  /** The call is hung up after this long, whichever engine is used. */
  maxSeconds: number;
  onTranscript(role: Role, content: string): void;
  onState(state: CallState): void;
  /** Called exactly once, however the call ends. Nothing else is called after it. */
  onEnd(reason: EndReason): void;
};

/** Call this straight from a tap, or the browser may refuse the microphone. */
export function startCall({ engine, maxSeconds, onTranscript, onState, onEnd, ...input }: StartCallOptions): { stop(): void } {
  let ended = false;
  let connected = false;
  let hangUp = () => {};
  const end = (reason: EndReason) => {
    if (ended) return;
    ended = true;
    clearTimeout(limit);
    try {
      hangUp();
    } finally {
      // Even if hanging up goes wrong, the screen must hear that the call is over.
      onState("ended");
      // It never began: Sarvam is down or refused it, perhaps because the credits have run out.
      onEnd(reason === "failed" && !connected ? "unavailable" : reason);
    }
  };
  const limit = setTimeout(() => end("time_limit"), maxSeconds * 1000);

  onState("connecting");
  try {
    hangUp = engines[engine](input, {
      connected: () => {
        if (ended) return;
        connected = true;
        onState("connected");
      },
      said: (role, content) => !ended && onTranscript(role, content),
      ended: end,
    });
    // The call may have ended before the engine could say how to hang up.
    if (ended) hangUp();
  } catch (error) {
    console.error("The call could not start", error);
    end("failed");
  }
  return { stop: () => end("stopped") };
}
