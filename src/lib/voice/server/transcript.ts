/** What a browser sends when a call ends, and what parents' calls and enquiries share about reading it. */
export type SpokenLine = { role: string; content: string };

const MAX_LINES = 300;
const MAX_CHARACTERS = 60_000;

/** Null when it can't be a conversation. */
export function readTranscript(text: string): SpokenLine[] | null {
  if (text.length > MAX_CHARACTERS) return null;
  try {
    const { transcript } = JSON.parse(text);
    if (!Array.isArray(transcript) || transcript.length > MAX_LINES) return null;
    if (!transcript.every((line) => typeof line?.role === "string" && typeof line.content === "string")) return null;
    return transcript.map(({ role, content }) => ({ role, content: content.trim() })).filter((line) => line.content);
  } catch {
    return null;
  }
}

/** "I'll pass your question to…", in the languages the agents speak. Hindi may be written in either script, with the words in either order. */
const question = "question|savaal|sawaal|sawal|सवाल|प्रश्न";
const people = { teacher: "teacher|shikshak|टीचर|शिक्षक|शिक्षिका|अध्यापक|अध्यापिका", team: "team|टीम" };
const word = (words: string) => `(?<![\\p{L}\\p{M}])(?:${words})(?![\\p{L}])`;

/** What the agent is told to say when it doesn't know. If the model then lists no question, the caller's words are kept. */
export function promisedQuestions(lines: SpokenLine[], to: "teacher" | "team") {
  const promise = new RegExp(`${word(question)}.*${word(people[to])}|${word(people[to])}.*${word("savaal|sawaal|sawal|सवाल|प्रश्न")}`, "iu");
  return [...new Set(lines.flatMap(({ role, content }, i) => {
    if (role !== "bot" || !promise.test(content)) return [];
    return lines.slice(0, i).findLast((line) => line.role !== "bot")?.content ?? [];
  }))];
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
export const saidByAssistant = (text: string, lines: SpokenLine[]) => lines.some((line) => line.role === "bot" && plain(line.content).includes(plain(text)));

/** Shorter than the time after which an unfinished call is released, so a slow reply can't lose the result. */
const READING_MS = 20_000;

/** The reading of a conversation, or an error when it takes too long. */
export async function inTime<T>(reading: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Reading the call took too long")), READING_MS);
  });
  try {
    return await Promise.race([reading, tooSlow]);
  } finally {
    clearTimeout(timer);
  }
}
