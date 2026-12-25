import { ApiProblem, route, sarvam } from "@/lib/teacher/sarvam";

const LANGUAGES = new Set(["bn", "en", "gu", "hi", "kn", "ml", "mr", "od", "pa", "ta", "te"].map((code) => `${code}-IN`));

export const POST = route(async (request) => {
  const { text, language } = await request.json().catch(() => ({}));
  if (typeof text !== "string" || !text.trim() || text.length > 1000) throw new ApiProblem(400, "bad_request", "There was nothing to say.");
  const result = await sarvam("/text-to-speech", {
    text,
    language_code: LANGUAGES.has(language) ? language : "en-IN",
    model: "bulbul:v3",
    speaker: process.env.SARVAM_VOICE ?? "priya",
    speech_sample_rate: 24000,
    output_audio_codec: "wav",
  }, request.signal);
  const audio = result.audios?.[0];
  if (!audio) throw new ApiProblem(502, "upstream", "My voice did not come through. Please try again.");
  return new Response(Buffer.from(audio, "base64"), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
});
