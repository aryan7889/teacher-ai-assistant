import { practiceMode } from "@/lib/notes/config";
import { acceptsAudio } from "@/lib/notes/pipeline";
import * as practice from "@/lib/notes/practice";
import * as sarvam from "@/lib/notes/sarvam";
import { listStudents } from "@/lib/notes/store";

/** Far more than 30 seconds of speech needs. */
const MAX_BYTES = 5_000_000;
const problem = (error: string, status: number) => Response.json({ error }, { status });

/** Turns a short clip into text. The audio is passed on and never stored. `?for=institute` only changes the practice sentence. */
export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!acceptsAudio(type)) return problem("This kind of audio isn’t supported.", 415);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return problem("This is too long. Speak for up to 30 seconds.", 413);
  const audio = new Uint8Array(await request.arrayBuffer());
  if (!audio.length) return problem("The recording is empty.", 400);
  try {
    const text = practiceMode()
      ? await practice.dictate(new URL(request.url).searchParams.get("for") === "institute")
      : await sarvam.dictate(audio, type.split(";")[0], listStudents().map((s) => s.name));
    return text ? Response.json({ text }) : problem("No speech was heard. Check the microphone and try again.", 422);
  } catch (error) {
    if (error instanceof sarvam.SarvamError) return problem(error.message, 502);
    throw error;
  }
}
