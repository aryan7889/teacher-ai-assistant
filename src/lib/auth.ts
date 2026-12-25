/**
 * The one place the landing pages touch authentication.
 *
 * The project has no auth backend yet, so both calls report "unavailable" and
 * the form tells the visitor plainly. Replace the bodies with your provider and
 * return `{ ok: true, redirectTo }`; the form handles the rest.
 */
export type AuthResult =
  | { ok: true; redirectTo: string }
  | { ok: false; reason: "unavailable" | "invalid-credentials" | "email-taken" };

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string };

export async function signIn(_input: SignInInput): Promise<AuthResult> {
  return { ok: false, reason: "unavailable" };
}

export async function createAccount(_input: SignUpInput): Promise<AuthResult> {
  return { ok: false, reason: "unavailable" };
}
