/** The real call, through Sarvam Voice Agents. Every started minute costs money, so it must always hang up. */
import type { AgentSettings, Engine, EngineInput } from "./types.ts";

const CONNECT_SECONDS = 15;

/** What this engine needs from the package, so that tests can stand in for it. */
export type Conversation = { start(): Promise<void>; stop(): Promise<void>; waitForConnect(seconds: number): Promise<boolean>; waitForDisconnect(): Promise<void> };
export type ConversationInput = {
  callJobId: number;
  direction?: EngineInput["direction"];
  sessionToken: string;
  agent: AgentSettings;
  said(role: string, content: string): void;
  agentEnded(): void;
};

/** Asked for first, so that waiting for permission is not a paid minute. */
export async function askForMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((track) => track.stop());
}

async function openConversation({ callJobId, direction, sessionToken, agent, said, agentEnded }: ConversationInput): Promise<Conversation> {
  // Loaded only for a real call.
  const { BrowserAudioInterface, ConversationAgent, InteractionType } = await import("@sarvam/voice-agents-sdk/browser");
  return new ConversationAgent({
    apiKey: "", // Our server adds the key.
    baseUrl: "/api/sarvam/",
    customHeaders: { Authorization: `Bearer ${sessionToken}` },
    config: {
      org_id: agent.orgId,
      workspace_id: agent.workspaceId,
      app_id: agent.appId,
      user_identifier: direction === "enquiry" ? `enquiry-${callJobId}` : String(callJobId), // The two are numbered separately.
      user_identifier_type: "custom",
      interaction_type: InteractionType.CALL,
      input_sample_rate: 16000,
      output_sample_rate: 16000,
      agent_variables: agent.variables,
      initial_bot_message: agent.greeting,
      initial_language_name: agent.language as never, // The package's own type for a language name isn't exported.
    },
    audioInterface: new BrowserAudioInterface(),
    transcriptCallback: async ({ role, content }) => said(role, content),
    endCallback: async () => agentEnded(),
  });
}

export const createVoiceEngine = (microphone: () => Promise<void>, open: (input: ConversationInput) => Promise<Conversation>): Engine => (input, events) => {
  let over = false;
  let conversation: Conversation | null = null;
  const stop = () => conversation?.stop().catch((error) => console.error("The call could not be hung up cleanly", error));

  const run = async () => {
    try {
      await microphone();
    } catch {
      return events.ended("no_microphone");
    }
    if (over) return;
    conversation = await open({
      ...input,
      said: (role, content) => content.trim() && events.said(role === "bot" ? "bot" : "user", content.trim()),
      agentEnded: () => events.ended("agent"),
    });
    if (over) return;
    await conversation.start();
    // The package connects even if it was stopped while it was still starting, so stop it again.
    if (over) return stop();
    if (!(await conversation.waitForConnect(CONNECT_SECONDS))) return events.ended("failed");
    if (over) return;
    events.connected();
    events.said("bot", input.agent.greeting);
    await conversation.waitForDisconnect();
    // If the agent or the parent ended the call, that was reported first and this is ignored.
    events.ended("failed");
  };
  run().catch((error) => {
    console.error("The call failed", error);
    events.ended("failed");
  });

  return () => {
    over = true;
    void stop();
  };
};

export const voiceAgentsEngine = createVoiceEngine(askForMicrophone, openConversation);
