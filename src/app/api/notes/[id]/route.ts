import { changeNote, view, type NoteChange } from "@/lib/notes/pipeline";
import { SarvamError } from "@/lib/notes/sarvam";
import { getNote, listStudents } from "@/lib/notes/store";

const MAX_TEXT = 600;
const MAX_NAME = 60;

function read(body: Record<string, unknown> | null): NoteChange | null {
  if (!body || typeof body !== "object") return null;
  const change: NoteChange = {};
  if ("studentId" in body) {
    if (!listStudents().some((s) => s.id === body.studentId)) return null;
    change.studentId = body.studentId as number;
  }
  if ("newStudent" in body) {
    const { name, className } = (body.newStudent ?? {}) as Record<string, unknown>;
    if (typeof name !== "string" || typeof className !== "string" || name.length > MAX_NAME || className.length > MAX_NAME || !/\p{L}/u.test(name)) return null;
    change.newStudent = { name: name.trim().replace(/\s+/g, " "), className: className.trim().replace(/\s+/g, " ") || null };
  }
  if ("summary" in body) {
    if (typeof body.summary !== "string" || !body.summary.trim() || body.summary.length > MAX_TEXT) return null;
    change.summary = body.summary.trim();
  }
  for (const key of ["strengths", "improvements"] as const) {
    if (!(key in body)) continue;
    const items = body[key];
    if (!Array.isArray(items) || items.length > 10 || !items.every((x) => typeof x === "string" && x.length <= MAX_TEXT)) return null;
    change[key] = items.map((x: string) => x.trim()).filter(Boolean);
  }
  if (body.textSure === true) change.textSure = true;
  if (typeof body.removed === "boolean") change.removed = body.removed;
  return Object.keys(change).length ? change : null;
}

/** Answers with the whole recording, because one note can change what the others show. */
export async function PATCH(request: Request, { params }: RouteContext<"/api/notes/[id]">) {
  const id = Number((await params).id);
  const change = read(await request.json().catch(() => null));
  if (!change) return Response.json({ error: "Check what you typed. A note needs some text, up to 600 characters, and a student needs a name, up to 60." }, { status: 400 });
  try {
    const result = await changeNote(id, change);
    if (result === "missing") return Response.json({ error: "This note doesn’t exist." }, { status: 404 });
    if (result === "locked") return Response.json({ error: "This note is already approved." }, { status: 409 });
    if (result === "exists") return Response.json({ error: "You already have a student with this name. Choose them from the list." }, { status: 409 });
  } catch (error) {
    if (error instanceof SarvamError) return Response.json({ error: `Your change wasn’t saved. ${error.message}` }, { status: 502 });
    throw error;
  }
  const { recordingId } = getNote(id);
  return Response.json(recordingId === null ? null : view(recordingId));
}
