/** Proves which parent a phone belongs to: number and PIN once, then a signed token (decision D1). */
import { createHmac, timingSafeEqual } from "node:crypto";
import { hashPin, matchesPin, one, run, transaction, type Row } from "../../db.ts";

const MAX_WRONG_PINS = 5;
const LOCK_MS = 15 * 60_000;
const PAIRED_MS = 30 * 86_400_000;

/** The same for a wrong number, a wrong PIN and a lock, so a stranger learns nothing (decision D4). */
export const PIN_ERROR = "That number and PIN don’t match. After five wrong tries, wait 15 minutes.";

/** Compared when the number is unknown, so that the answer takes just as long. */
const nobody = hashPin("none");

/** The parent with this number and PIN, or null. Pairing and calling in share it, so they share the lock. */
export function checkPin(phone: string, pin: string, now = new Date()): Row | null {
  return transaction(() => {
    const parent = one("SELECT * FROM guardians WHERE phone = ?", phone);
    const right = matchesPin(pin, String(parent?.pin_hash ?? nobody));
    if (!parent || (parent.locked_until && String(parent.locked_until) > now.toISOString())) return null;
    if (right) {
      run("UPDATE guardians SET failed_pin_count = 0, locked_until = NULL WHERE id = ?", parent.id);
      return parent;
    }
    const wrong = Number(parent.failed_pin_count) + 1;
    if (wrong < MAX_WRONG_PINS) run("UPDATE guardians SET failed_pin_count = ? WHERE id = ?", wrong, parent.id);
    else run("UPDATE guardians SET failed_pin_count = 0, locked_until = ? WHERE id = ?", new Date(now.getTime() + LOCK_MS).toISOString(), parent.id);
    return null;
  });
}

/** Signed with the stored PIN, so a new PIN from the teacher ends every old token. */
const sign = (guardianId: number, until: number, pinHash: string) => createHmac("sha256", pinHash).update(`phone:${guardianId}:${until}`).digest();

export function pairPhone(phone: string, pin: string, now = new Date()) {
  const parent = checkPin(phone, pin, now);
  if (!parent) return null;
  const until = now.getTime() + PAIRED_MS;
  const signature = sign(Number(parent.id), until, String(parent.pin_hash)).toString("base64url");
  return { phoneToken: `${parent.id}.${until}.${signature}`, guardianName: String(parent.name) };
}

/** The id of the parent this phone is paired with, or null. */
export function pairedParent(token: string, now = new Date()): number | null {
  const [, id, until, signature] = token.match(/^(\d{1,15})\.(\d{1,15})\.([\w-]{43})$/) ?? [];
  if (!signature || Number(until) <= now.getTime()) return null;
  const parent = one("SELECT pin_hash FROM guardians WHERE id = ?", Number(id));
  if (!parent) return null;
  return timingSafeEqual(Buffer.from(signature, "base64url"), sign(Number(id), Number(until), String(parent.pin_hash))) ? Number(id) : null;
}
