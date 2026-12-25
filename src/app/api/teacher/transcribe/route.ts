import { ApiProblem, route, sarvam } from "@/lib/teacher/sarvam";

const MAX_BYTES = 1_200_000; // 30 s of 16 kHz mono WAV, plus headroom

export const POST = route(async (request) => {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) throw new ApiProblem(413, "too_long", "That was a little long. Try a shorter question.");
  const audio = await request.blob();
  if (!audio.size || audio.size > MAX_BYTES) throw new ApiProblem(400, "bad_audio", "No usable audio was received.");
  const form = new FormData();
  form.set("file", new File([audio], "turn.wav", { type: "audio/wav" }));
  form.set("model", "saaras:v4");
  form.set("mode", "transcribe");
  form.set("language_code", "unknown");
  const result = await sarvam("/speech-to-text", form, request.signal);
  return Response.json({ text: String(result.transcript ?? "").trim(), language: result.language_code ?? "en-IN" });
});
