import { listTests, readTest, saveTest } from "@/lib/marks/marks";

export function GET() {
  return Response.json(listTests());
}

/** Saves a test the teacher has read back. Parents can ask about it from the next call. */
export async function POST(request: Request) {
  const test = readTest(await request.json().catch(() => null));
  if (typeof test === "string") return Response.json({ error: test }, { status: 400 });
  return Response.json(saveTest(test), { status: 201 });
}
