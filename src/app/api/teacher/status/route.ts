import { isConfigured } from "@/lib/teacher/sarvam";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ready: isConfigured() });
}
