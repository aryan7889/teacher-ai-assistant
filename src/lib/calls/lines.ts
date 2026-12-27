/** Sarvam allows only so many conversations at once. Parents and enquiries share the lines. */
import { one } from "../db.ts";
import { HANG_UP_MARGIN_SECONDS, maxCallSeconds } from "./settings.ts";

/** A conversation that began before this must be over, because every call is hung up in time. */
export const overIfBegunBefore = (now: Date) => new Date(now.getTime() - (maxCallSeconds() + HANG_UP_MARGIN_SECONDS) * 1000).toISOString();

/** Calls ringing or going on now. A parent's own earlier call can be left out, because calling in ends it. */
export function linesInUse(now: Date, exceptGuardianId = 0) {
  const parents = Number(one("SELECT count(*) AS n FROM call_jobs WHERE status = 'in_call' AND guardian_id <> ?", exceptGuardianId)!.n);
  return parents + Number(one("SELECT count(*) AS n FROM enquiries WHERE status = 'talking' AND created_at >= ?", overIfBegunBefore(now))!.n);
}
