import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import AuthCard from "../AuthCard";
import ResetPasswordForm from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Set a new password" };

// Opened from the "reset your password" email (which logs the person in),
// or by a logged-in person who wants to change their password.
export default function ResetPasswordPage() {
  return (
    <AuthCard title="Set a new password" subtitle="Choose a new password for your SkillBridge account.">
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <ResetPasswordContent />
      </Suspense>
    </AuthCard>
  );
}

async function ResetPasswordContent() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  // Not logged in: the link was old, already used, or opened in another browser.
  if (!data?.claims) {
    return (
      <div className="space-y-4 text-sm">
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          This reset link has expired or was opened in a different browser.
        </p>
        <Link
          href="/forgot-password"
          className="block w-full rounded-lg bg-brand px-4 py-2.5 text-center font-semibold text-white hover:bg-brand-hover dark:text-background"
        >
          Send me a new link
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="mb-5 text-sm text-muted">
        Changing the password for <span className="font-medium text-foreground">{String(data.claims.email ?? "")}</span>
      </p>
      <ResetPasswordForm />
    </>
  );
}
