import { after } from "next/server";
import { MAX_AUDIO_BYTES } from "@/lib/notes/config";
import { acceptsAudio, createRecording, process } from "@/lib/notes/pipeline";

export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!acceptsAudio(type)) return Response.json({ error: "This kind of audio isn’t supported." }, { status: 415 });
  if (Number(request.headers.get("content-length")) > MAX_AUDIO_BYTES) return Response.json({ error: "This recording is too long. Keep it under two hours." }, { status: 413 });
  const audio = new Uint8Array(await request.arrayBuffer());
  if (!audio.length) return Response.json({ error: "The recording is empty." }, { status: 400 });
  const id = await createRecording(audio, type);
  const work = process(id);
  after(() => work);
  return Response.json({ id }, { status: 201 });
}
