import { startCalls } from "@/lib/calls/queue";

export function POST() {
  return Response.json(startCalls());
}
