import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server.js";
import { practiceMode } from "./lib/notes/config.ts";

export const config = { matcher: ["/api/:path*", "/calls/:path*", "/classroom/:path*", "/home/:path*", "/messages/:path*", "/notes/:path*", "/report/:path*", "/setup/:path*", "/students/:path*", "/tests/:path*"] };

const same = (a: string, b: string) => {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
};

/** Callers don't have the teacher password. Every route below checks a PIN, a phone token or a call token itself, or has a daily limit. */
const forCallers = /^\/api\/(parent|calls|sarvam|enquiry)\//;

/** Student notes sit behind one teacher password. It is optional only in practice mode on your own computer. */
export function proxy(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (request.method !== "GET" && site && site !== "same-origin") return new NextResponse("Not allowed", { status: 403 });

  if (forCallers.test(request.nextUrl.pathname)) return NextResponse.next();

  const password = process.env.TEACHER_PASSWORD?.trim();
  if (!password) {
    if (practiceMode() && process.env.ONLINE !== "true") return NextResponse.next();
    return new NextResponse("Set TEACHER_PASSWORD, then restart the app. It is needed online, and whenever practice mode is off.", { status: 503 });
  }
  const [scheme, sent] = (request.headers.get("authorization") ?? "").split(" ");
  const typed = scheme === "Basic" ? Buffer.from(sent ?? "", "base64").toString().replace(/^[^:]*:/, "") : "";
  if (same(typed, password)) return NextResponse.next();
  return new NextResponse("Enter the teacher password.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="After Bell", charset="UTF-8"' } });
}
