import { getInstitute, readDetails, saveDraft } from "@/lib/institute/institute";

export function GET() {
  return Response.json(getInstitute());
}

/** Saves a draft. Calls keep using the approved text. */
export async function PUT(request: Request) {
  const details = readDetails(await request.json().catch(() => null));
  if (typeof details === "string") return Response.json({ error: details }, { status: 400 });
  return Response.json(saveDraft(details));
}
