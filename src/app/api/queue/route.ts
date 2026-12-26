import { listQueue } from "@/lib/calls/queue";

// Reading the list also ends stale calls, so it must never be answered from a build-time copy.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ calls: listQueue() });
}
