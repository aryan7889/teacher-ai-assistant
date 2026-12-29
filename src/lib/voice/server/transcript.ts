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
const people = {
  teacher: "teacher|shikshak|टीचर|शिक्षक|शिक्षिका|अध्यापक|अध्यापिका|टीचर(?:कडे|ला|ना)|शिक्षकां(?:कडे|ना)",
  team: "team|टीम|टीम(?:कडे|ला)",
};
/** Beginnings of words, because these languages join endings to them. Bengali, Gujarati, Kannada, Malayalam, Tamil, Telugu. */
const questionStems = "প্রশ্ন|પ્રશ્ન|સવાલ|ಪ್ರಶ್ನೆ|ചോദ്യ|கேள்வி|ప్రశ్న";
const peopleStems = {
  teacher: "টিচার|শিক্ষক|শিক্ষিকা|ટીચર|શિક્ષક|ಟೀಚರ್|ಶಿಕ್ಷಕ|ടീച്ച|അധ്യാപ|டீச்ச|ஆசிரிய|టీచర్|ఉపాధ్యాయ",
  team: "টিম|ટીમ|ಟೀಮ್|ತಂಡ|ടീം|ടീമ|டீம்|டீமு|குழு|టీమ్|బృంద",
};
const start = "(?<![\\p{L}\\p{M}])";
const word = (words: string) => `${start}(?:${words})(?![\\p{L}])`;
const either = (words: string, stems: string) => `(?:${word(words)}|${start}(?:${stems}))`;

/** What the agent is told to say when it doesn't know. If the model then lists no question, the caller's words are kept. */
export function promisedQuestions(lines: SpokenLine[], to: "teacher" | "team") {
  const person = either(people[to], peopleStems[to]);
  const promise = new RegExp(`${either(question, questionStems)}.*${person}|${person}.*${either("savaal|sawaal|sawal|सवाल|प्रश्न", questionStems)}`, "iu");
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
