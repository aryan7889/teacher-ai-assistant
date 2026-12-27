import { setEnquiryHandled } from "@/lib/enquiries/enquiries";

/** For staff. It is under `enquiries`, because `/api/enquiry/` needs no teacher password. */
export async function POST(request: Request, { params }: RouteContext<"/api/enquiries/[id]/handled">) {
  const { handled } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof handled !== "boolean") return Response.json({ error: "Say whether the enquiry is handled." }, { status: 400 });
  return setEnquiryHandled(Number((await params).id), handled) ? Response.json({}) : Response.json({ error: "This enquiry isn’t in the list any more." }, { status: 404 });
}
