import { languages, readPhone, removeParent, saveParent, type Language } from "@/lib/calls/parents";

const MAX_NAME = 60;
const problem = (error: string, status: number) => Response.json({ error }, { status });

export async function PUT(request: Request, { params }: RouteContext<"/api/students/[id]/parent">) {
  const { name, phone, language, sameParent } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !/\p{L}/u.test(name) || name.length > MAX_NAME) return problem("Type the parent’s name, up to 60 characters.", 400);
  const number = typeof phone === "string" ? readPhone(phone) : null;
  if (!number) return problem("Check the phone number. It should be an Indian mobile number with 10 digits.", 400);
  if (typeof language !== "string" || !Object.hasOwn(languages, language)) return problem("Choose a language.", 400);

  const result = saveParent(Number((await params).id), { name: name.trim().replace(/\s+/g, " "), phone: number, language: language as Language }, sameParent === true);
  if (result.status === "missing") return problem("This student doesn’t exist.", 404);
  if (result.status === "taken") {
    const taken = { name: result.parent.name, students: result.parent.students };
    return Response.json({ error: `This number is already saved for ${taken.name}.`, taken }, { status: 409 });
  }
  return Response.json({ name: result.name, pin: result.pin });
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/students/[id]/parent">) {
  const result = removeParent(Number((await params).id));
  if (result === "missing") return problem("This student has no parent saved.", 404);
  if (result === "busy") return problem("This parent is on a call right now. Try again when it ends.", 409);
  return Response.json({});
}
