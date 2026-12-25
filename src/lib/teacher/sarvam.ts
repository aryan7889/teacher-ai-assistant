import "server-only";

/** Server-side access to Sarvam AI. The key never reaches the browser. */
const BASE = process.env.SARVAM_API_URL ?? "https://api.sarvam.ai";

export const isConfigured = () => Boolean(process.env.SARVAM_API_KEY);

export class ApiProblem extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export async function sarvam(path: string, body: FormData | object, signal: AbortSignal) {
  if (!isConfigured()) throw new ApiProblem(503, "not_configured", "The speech service needs an API key.");
  const form = body instanceof FormData;
  const response = await fetch(BASE + path, {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, ...(form ? {} : { "Content-Type": "application/json" }) },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (response.ok) return response.json();
  console.error(`Sarvam ${path} failed: ${response.status}`, (await response.text()).slice(0, 300));
  if (response.status === 401 || response.status === 403) throw new ApiProblem(503, "bad_key", "The speech service rejected its API key.");
  if (response.status === 429) throw new ApiProblem(429, "busy", "Too many requests just now. Try again in a moment.");
  throw new ApiProblem(502, "upstream", "The speech service had a problem. Please try again.");
}

/** Wraps a route: blocks other sites from spending the key and turns failures into JSON. */
export function route(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      const origin = request.headers.get("origin");
      if (origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) {
        throw new ApiProblem(403, "forbidden", "Requests must come from this site.");
      }
      return await handler(request);
    } catch (error) {
      if (error instanceof ApiProblem) return Response.json({ code: error.code, message: error.message }, { status: error.status });
      if (request.signal.aborted) return new Response(null, { status: 499 });
      console.error(error);
      return Response.json({ code: "upstream", message: "Could not reach the speech service. Please try again." }, { status: 502 });
    }
  };
}
