import { after } from "next/server";
import { readLearned } from "@/lib/learned/learned";
import { learn, settleOthers } from "@/lib/learned/match";
import { answerQuestion } from "@/lib/report/questions";

/** `remember` is the question as others would ask it, when the answer is for everybody. */
export async function POST(request: Request, { params }: RouteContext<"/api/questions/[id]/answer">) {
  const body = await request.json().catch(() => null);
  const input = body?.remember === undefined ? null : readLearned({ question: body.remember, answer: body.answer });
  // Checked first, so that the parent isn't answered while the rest is refused.
  if (typeof input === "string") return Response.json({ error: input }, { status: 400 });
  const result = answerQuestion(Number((await params).id), body?.answer);
  if (result.status !== 200) return Response.json({ error: result.error }, { status: result.status });
  if (!input) return Response.json(result.question);
  const { id, replaced } = await learn(input);
  after(() => settleOthers(id));
  return Response.json({ ...result.question, remembered: { id, replaced } });
}
