import { answerQuestion } from "@/lib/report/questions";

export async function POST(request: Request, { params }: RouteContext<"/api/questions/[id]/answer">) {
  const body = await request.json().catch(() => null);
  const result = answerQuestion(Number((await params).id), body?.answer);
  return result.status === 200 ? Response.json(result.question) : Response.json({ error: result.error }, { status: result.status });
}
