import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { routes } from "@/lib/site";

export const metadata: Metadata = { title: "Get Started" };

export default function GetStartedPage() {
  return (
    <AuthShell
      title="Let’s set up your classroom."
      intro="Start with an account. Your classes and subjects come next."
      switchPrompt="Already have an account?"
      switchLabel="Sign in"
      switchHref={routes.signIn}
    >
      <AuthForm mode="sign-up" />
    </AuthShell>
  );
}
