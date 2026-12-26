import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return (
    <AuthShell
      title="Welcome back."
      intro="Your notes and call list are where you left them."
      switchPrompt="New here?"
      switchLabel="Create an account"
      switchHref={routes.getStarted}
    >
      <AuthForm mode="sign-in" />
    </AuthShell>
  );
}
