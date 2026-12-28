/** Stands in for Sarvam in practice mode: a scripted call with no microphone, no network and no credits. */
import { COMING, RECORD_TITLE } from "../../marks/types.ts";
import type { AgentSettings, Engine, Role } from "./types.ts";

const CONNECT_MS = 800;
/** Sarvam sends no caption for its greeting, so the script leaves the same silence instead of hiding that. */
const GREETING_MS = 2500;
const readingTime = (text: string) => 700 + text.split(/\s+/).length * 150;

/** One line of the approved institute details, word for word. */
const fact = (info: string, label: string) => info.split("\n").find((line) => line.startsWith(`${label}: `))?.slice(label.length + 2);

/** What the team has already answered to exactly this question. */
const learned = (info: string, question: string) => info.split("\n").find((line) => line.startsWith(`Q: ${question} A: `))?.slice(`Q: ${question} A: `.length);
/** The question, then the team's answer if there is one, or else the promise to ask. */
const ask = (info: string, question: string, otherwise: string): [Role, string][] => {
  const answer = learned(info, question);
  return [["user", question], ["bot", answer ? `${answer} Goodbye.` : otherwise]];
};

/** A new student, who is told approved facts and then asks for something nobody approved. */
export function mockEnquiry({ institute_info }: AgentSettings["variables"]): [Role, string][] {
  const unknown = "I don’t have that information. I’ll pass your question to our team.";
  return [
    ["user", "Hello. Which courses do you have?"],
    ["bot", fact(institute_info, "Courses and batches") ?? unknown],
    ["bot", "Which course are you interested in?"],
    ["user", "The first one. What are the fees?"],
    ["bot", fact(institute_info, "Fees") ?? unknown],
    ["user", "What were your past results?"],
    ["bot", fact(institute_info, "Past results") ?? unknown],
    ["user", "Who are the teachers?"],
    ["bot", fact(institute_info, "Teachers") ?? unknown],
    ...ask(institute_info, "Can you give me 50 percent off?", "I can’t promise that. I’ll pass your question to our team. They will call you back. Goodbye."),
  ];
}

/** What is said after the greeting. Every fact comes from the brief or the approved institute details. */
export function mockScript({ guardian_name, call_brief, institute_info }: AgentSettings["variables"], incoming = false): [Role, string][] {
  // Who the parent is, and what there is nothing about, are not something to read out.
  const [brief, record] = call_brief.split(`\n\n${RECORD_TITLE}\n`);
  const lastTest = record?.split("\n").find((line) => !line.includes(COMING));
  const aboutTests: [Role, string][] = lastTest ? [["user", "How was the last test?"], ["bot", lastTest]] : [];
  const points = brief.split("\n").map((line) => line.trim()).filter((line) => line && !/^(Parent:|No feedback to share about )/.test(line));
  const script: [Role, string][] = [["user", incoming ? "Hello. I would like to know how my child is doing in class." : `Yes, this is ${guardian_name}.`]];
  // A parent who calls in also asks about fees, once they are approved.
  const fees = incoming && fact(institute_info, "Fees");
  const aboutFees: [Role, string][] = fees ? [["user", "What are the fees?"], ["bot", fees]] : [];
  if (!points.length && incoming) {
    return [
      ...script,
      ["bot", "There is nothing new from the teacher right now. Is there anything I can ask for you?"],
      ...aboutTests,
      ...aboutFees,
      ...ask(institute_info, "When is the next parents’ meeting?", "I don’t have that information. I’ll pass your question to the teacher. Goodbye."),
    ];
  }
  if (!points.length) return [...script, ["bot", "Thank you. The teacher will call you back. Goodbye."]];
  for (const point of points) script.push(["bot", point]);
  script.push(...aboutTests, ...aboutFees);
  // One question, so that saving and answering it can be tried without credits. Never after an answer, or it would go on for ever.
  const asks = points.some((point) => /^School message.*\bfee\b/i.test(point)) && !points.some((point) => point.startsWith("Answer to the question"));
  if (asks) {
    return [
      ...script,
      ...ask(institute_info, "Can I pay the fee online?", "I don’t have that information. I’ll pass your question to the teacher. Goodbye."),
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
  const script = direction === "enquiry" ? mockEnquiry(agent.variables) : mockScript(agent.variables, direction === "incoming");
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
