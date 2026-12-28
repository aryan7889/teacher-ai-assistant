/**
 * Are the three voice agents ready? Free: it asks Sarvam for a call address and never makes the call.
 *
 *   node scripts/check-agents.mjs
 *
 * It can't see an agent's variables or instructions. Only a real call shows those.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "../.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name) => process.env[name]?.trim() ?? "";
const agents = { Outbound: "SARVAM_OUTBOUND_APP_ID", Inbound: "SARVAM_INBOUND_APP_ID", Enquiry: "SARVAM_ENQUIRY_APP_ID" };
const missing = ["SARVAM_VOICE_API_KEY", "SARVAM_ORG_ID", "SARVAM_WORKSPACE_ID"].filter((name) => !env(name));
if (missing.length) {
  console.log(`Fill in ${missing.join(", ")} in .env.local first.`);
  process.exit(1);
}

async function check(setting) {
  const id = env(setting);
  if (!id) return `NOT YET: ${setting} is empty in .env.local`;
  if (Object.values(agents).some((other) => other !== setting && env(other) === id)) return `WRONG: ${setting} has the same id as another agent`;
  try {
    const url = `https://apps.sarvam.ai/api/app-runtime/orgs/${env("SARVAM_ORG_ID")}/workspaces/${env("SARVAM_WORKSPACE_ID")}/apps/${encodeURIComponent(id)}/url?interaction_type=call`;
    const answer = await fetch(url, { headers: { "X-API-Key": env("SARVAM_VOICE_API_KEY") }, signal: AbortSignal.timeout(15_000) });
    if (answer.status === 404) return "NOT FOUND: commit a version in the dashboard, and check that the id is copied fully";
    if (answer.status === 401 || answer.status === 403) return "REFUSED: check SARVAM_VOICE_API_KEY";
    if (!answer.ok) return `PROBLEM: Sarvam answered ${answer.status}`;
    return (await answer.json()).url ? "READY" : "PROBLEM: Sarvam sent no call address";
  } catch {
    return "PROBLEM: Sarvam can’t be reached. Check the internet connection";
  }
}

const results = await Promise.all(Object.values(agents).map(check));
Object.keys(agents).forEach((name, i) => console.log(`${name.padEnd(9)} ${results[i]}`));
process.exitCode = results.every((result) => result === "READY") ? 0 : 1;
