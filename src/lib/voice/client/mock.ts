/** Stands in for Sarvam in practice mode: a scripted call with no microphone, no network and no credits. */
import type { AgentSettings, Engine, Role } from "./types.ts";

const CONNECT_MS = 800;
/** Sarvam sends no caption for its greeting, so the script leaves the same silence instead of hiding that. */
const GREETING_MS = 2500;
const readingTime = (text: string) => 700 + text.split(/\s+/).length * 150;

/** What is said after the greeting. Every fact comes from the brief. */
export function mockScript({ guardian_name, call_brief }: AgentSettings["variables"], incoming = false): [Role, string][] {
  // The brief's first line says who the parent is, which is not something to read out.
  const points = call_brief.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("Parent:"));
  const script: [Role, string][] = [["user", incoming ? "Hello. I would like to know how my child is doing in class." : `Yes, this is ${guardian_name}.`]];
  if (!points.length && incoming) {
    return [
      ...script,
      ["bot", "There is nothing new from the teacher right now. Is there anything I can ask for you?"],
      ["user", "When is the next parents’ meeting?"],
      ["bot", "I don’t have that information. I’ll pass your question to the teacher. Goodbye."],
    ];
  }
  if (!points.length) return [...script, ["bot", "Thank you. The teacher will call you back. Goodbye."]];
  for (const point of points) script.push(["bot", point]);
  // One question, so that saving and answering it can be tried without credits. Never after an answer, or it would go on for ever.
  const asks = points.some((point) => /^School message.*\bfee\b/i.test(point)) && !points.some((point) => point.startsWith("Answer to the question"));
  if (asks) {
    return [
      ...script,
      ["user", "Can I pay the fee online?"],
      ["bot", "I don’t have that information. I’ll pass your question to the teacher. Goodbye."],
    ];
  }
  return [
    ...script,
    ["bot", "Can you help with this at home this week?"],
    ["user", "Yes, we will do that this week."],
    ["bot", "Thank you. I will tell the teacher that you will help this week. Goodbye."],
  ];
}

export const mockEngine: Engine = ({ agent, direction }, events) => {
  const script = mockScript(agent.variables, direction === "incoming");
  let timer: ReturnType<typeof setTimeout>;

  const play = (at: number) => {
    if (at === script.length) return events.ended("agent");
    const [role, content] = script[at];
    events.said(role, content);
    timer = setTimeout(play, readingTime(content), at + 1);
  };
  timer = setTimeout(() => {
    events.connected();
    timer = setTimeout(play, GREETING_MS, 0);
  }, CONNECT_MS);
  return () => clearTimeout(timer);
};
