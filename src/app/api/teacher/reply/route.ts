import { ApiProblem, route, sarvam } from "@/lib/teacher/sarvam";

const PERSONA = `You are a warm, patient teacher talking aloud with one learner in a sunny classroom.
Your words are spoken by a voice, so write only what should be said: no lists, headings, emoji, symbols or stage directions.
Keep each reply to two or three short sentences, unless the learner asks for more. Explain with everyday examples, and often end with one small question that checks understanding.
Reply in the language the learner used, in its own script. If you are not sure of a fact, say so.`;

type Message = { role: "user" | "assistant"; content: string };

const isMessage = (m: unknown): m is Message =>
  typeof m === "object" && m !== null && ["user", "assistant"].includes((m as Message).role) &&
  typeof (m as Message).content === "string" && (m as Message).content.length <= 4000;

export const POST = route(async (request) => {
  const { messages } = await request.json().catch(() => ({}));
  if (!Array.isArray(messages) || !messages.length || messages.length > 24 || !messages.every(isMessage) || (messages.at(-1) as Message).role !== "user") {
    throw new ApiProblem(400, "bad_request", "That message could not be read.");
  }
  const result = await sarvam("/v1/chat/completions", {
    model: "sarvam-105b-conversations",
    temperature: 0.5,
    max_tokens: 400,
    messages: [{ role: "system", content: PERSONA }, ...messages.map(({ role, content }) => ({ role, content }))],
  }, request.signal);
  const text = String(result.choices?.[0]?.message?.content ?? "").replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
  if (!text) throw new ApiProblem(502, "upstream", "I lost my train of thought. Please ask again.");
  return Response.json({ text });
});
