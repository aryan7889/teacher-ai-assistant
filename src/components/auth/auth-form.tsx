"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createAccount, signIn, type AuthResult } from "@/lib/auth";

type Mode = "sign-in" | "sign-up";

const messages: Record<Extract<AuthResult, { ok: false }>["reason"], string> = {
  unavailable: "Accounts aren’t open yet. Nothing you typed was sent or saved.",
  "invalid-credentials": "That email and password don’t match. Check both and try again.",
  "email-taken": "An account already uses that email. Sign in instead.",
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const signingUp = mode === "sign-up";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "");
    const credentials = { email: read("email").trim(), password: read("password") };

    setPending(true);
    setMessage(undefined);
    try {
      const result = await (signingUp
        ? createAccount({ ...credentials, name: read("name").trim() })
        : signIn(credentials));
      if (result.ok) router.push(result.redirectTo);
      else setMessage(messages[result.reason]);
    } catch {
      setMessage("We couldn’t reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    // `post` keeps the password out of the URL if the form is sent before scripts load.
    <form method="post" onSubmit={onSubmit} className="mt-9 space-y-5">
      {signingUp && <Field label="Your name" name="name" autoComplete="name" />}
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete={signingUp ? "new-password" : "current-password"}
        minLength={signingUp ? 8 : undefined}
        hint={signingUp ? "At least 8 characters" : undefined}
      />
      <button
        type="submit"
        disabled={pending}
        className="h-14 w-full rounded-full bg-ink text-lg font-semibold text-white transition duration-300 ease-settle hover:bg-blazer active:scale-[0.99] disabled:opacity-60"
      >
        {signingUp ? "Create account" : "Sign in"}
      </button>
      <p role="status" className={message ? "rounded-2xl bg-sun-light px-5 py-4 leading-relaxed" : "sr-only"}>
        {message}
      </p>
    </form>
  );
}

type FieldProps = React.ComponentProps<"input"> & { label: string; name: string; hint?: string };

function Field({ label, name, hint, ...props }: FieldProps) {
  return (
    <div>
      <label htmlFor={name} className="font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        required
        aria-describedby={hint ? `${name}-hint` : undefined}
        className="mt-2 h-13 w-full rounded-xl border border-ink/40 bg-white px-4 text-lg transition-colors hover:border-ink/70"
        {...props}
      />
      {hint && (
        <p id={`${name}-hint`} className="mt-1.5 text-sm text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
