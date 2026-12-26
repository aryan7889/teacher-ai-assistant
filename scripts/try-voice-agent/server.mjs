/**
 * Phase 0, test 2: does a real browser call work, and does the agent use our variables?
 *
 *   cd scripts/try-voice-agent
 *   npm install
 *   npm start
 *
 * Opening the page is free. Pressing "Start call" SPENDS CREDITS.
 *
 * The voice package asks `baseUrl` for a signed address, then connects straight to Sarvam.
 * That one request is all this server passes on, and it adds the key here. Read from the source
 * of @sarvam/voice-agents-sdk 0.0.42 (dist/modules/socket-manager.js), as the docs don't say.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const UPSTREAM = "https://apps.sarvam.ai/api/app-runtime/";
const PORT = 3100;
const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, "../../.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name) => process.env[name]?.trim() ?? "";
// The Voice Agents dashboard issues its own keys. Set the second name only if the usual key is refused.
const key = env("SARVAM_VOICE_API_KEY") || env("SARVAM_API_KEY");
const ids = { org_id: env("SARVAM_ORG_ID"), workspace_id: env("SARVAM_WORKSPACE_ID"), app_id: env("SARVAM_OUTBOUND_APP_ID") };
const missing = [
  !key && "SARVAM_API_KEY",
  !ids.org_id && "SARVAM_ORG_ID",
  !ids.workspace_id && "SARVAM_WORKSPACE_ID",
  !ids.app_id && "SARVAM_OUTBOUND_APP_ID",
].filter(Boolean);

const signedPath = `orgs/${ids.org_id}/workspaces/${ids.workspace_id}/apps/${ids.app_id}/url`;
const token = randomBytes(32).toString("base64url");
const hasToken = (header = "") => {
  const sent = Buffer.from(header);
  const real = Buffer.from(`Bearer ${token}`);
  return sent.length === real.length && timingSafeEqual(sent, real);
};

const { outputFiles } = await build({ entryPoints: [path.join(here, "page.js")], bundle: true, format: "esm", platform: "browser", external: ["ws"], write: false, logLevel: "warning" });
const script = outputFiles[0].text;
const html = readFileSync(path.join(here, "index.html"), "utf8").replace("__SETTINGS__", () => JSON.stringify({ ids, token, missing }).replaceAll("<", "\\u003c"));

createServer(async (request, response) => {
  const send = (status, type, body) => response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }).end(body);
  // Another site must not reach this server through a renamed address.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(request.headers.host)) return send(403, "text/plain", "Not allowed");
  const url = new URL(request.url, `http://localhost:${PORT}`);
  if (request.method !== "GET") return send(405, "text/plain", "Not allowed");
  if (url.pathname === "/") return send(200, "text/html; charset=utf-8", html);
  if (url.pathname === "/page.js") return send(200, "text/javascript; charset=utf-8", script);
  if (!url.pathname.startsWith("/api/sarvam/")) return send(404, "text/plain", "Not found");

  if (!hasToken(request.headers.authorization)) return send(401, "text/plain", "This call has no valid token.");
  if (missing.length || url.pathname !== `/api/sarvam/${signedPath}`) return send(404, "text/plain", "Only the signed call address is allowed.");
  try {
    const answer = await fetch(`${UPSTREAM}${signedPath}?interaction_type=call`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(15_000) });
    console.log(`Signed address: Sarvam answered ${answer.status}`);
    send(answer.status, answer.headers.get("content-type") ?? "text/plain", await answer.text());
  } catch (error) {
    console.error("Could not reach Sarvam:", error.message);
    send(502, "text/plain", "Could not reach Sarvam.");
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(missing.length ? `Still missing in .env.local: ${missing.join(", ")}` : "All settings found.");
  console.log(`Open http://localhost:${PORT} and press Start call. Ctrl+C stops this server.`);
});
