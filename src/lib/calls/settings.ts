import { practiceMode } from "../notes/config.ts";

const number = (name: string, fallback: number) => {
  const value = Number(process.env[name] || NaN);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};
const minutes = (clock: string) => {
  const [hours, mins] = clock.split(":").map(Number);
  return hours * 60 + (mins || 0);
};

/** Sarvam's pay-as-you-go plan allows 4 calls at once, so we never start more than 3. */
export const MAX_ACTIVE_CALLS = 3;
/** Leaves a parent who calls in the fourth line. */
export const MAX_LINES = MAX_ACTIVE_CALLS + 1;
/** Real calls cost money, and a parent can start these without the teacher. */
export const maxIncomingPerDay = () => number("MAX_INCOMING_PER_DAY", 5);
/** There is no PIN on an enquiry, so these protect the credits. */
export const maxEnquiriesPerDay = () => number("MAX_ENQUIRIES_PER_DAY", 10);
export const maxEnquiriesPerNumber = () => number("MAX_ENQUIRIES_PER_NUMBER", 2);
export const RING_SECONDS = 30;
/** After the time limit, before an unfinished call is given up. */
export const HANG_UP_MARGIN_SECONDS = 30;
export const maxCallSeconds = () => number("MAX_CALL_SECONDS", 120);
export const maxAttempts = () => number("MAX_ATTEMPTS", 3);
export const goodNewsDelayMinutes = () => number("GOOD_NEWS_DELAY_MINUTES", 0);

/** Calling hours are Indian time. Practice mode ignores them unless told otherwise. */
export function insideCallHours(now: Date) {
  const ignore = process.env.IGNORE_CALL_HOURS?.trim().toLowerCase();
  if (ignore ? ignore === "true" : practiceMode()) return true;
  const time = minutes(now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
  return time >= minutes(process.env.CALL_HOURS_START || "17:00") && time < minutes(process.env.CALL_HOURS_END || "20:00");
}
