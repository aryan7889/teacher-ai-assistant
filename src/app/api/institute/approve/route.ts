import { approve, readDetails } from "@/lib/institute/institute";

const problem = (error: string, status: number) => Response.json({ error }, { status });

/** The details the owner has just read are sent back, so nothing else can be approved by mistake. */
export async function POST(request: Request) {
  const details = readDetails(await request.json().catch(() => null));
  if (typeof details === "string") return problem(details, 400);
  const result = approve(details);
  if (result === "changed") return problem("These details were changed somewhere else. Read them again before you approve.", 409);
  if (Array.isArray(result)) return problem(`This names ${result.join(", ")}, a student here. Callers must never hear about a student, so take the name out.`, 400);
  return Response.json(result);
}
