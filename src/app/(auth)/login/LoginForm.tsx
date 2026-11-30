"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { logIn, type AuthFormState } from "../actions";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(logIn, {});
  const searchParams = useSearchParams();

  // If someone was sent here from a private page (e.g. /dashboard),
  // send them back there after logging in.
  const next = searchParams.get("next") ?? "/dashboard";
  // Shown when the email confirmation link didn't work.
  const linkError = searchParams.get("error") === "link"
    ? "That confirmation link is invalid or has expired. Try logging in, or sign up again."
    : undefined;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <FormField label="Email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <div>
        <FormField label="Password" name="password" type="password" autoComplete="current-password" />
        <Link href="/forgot-password" className="mt-2 inline-block text-sm font-medium text-brand hover:underline">
          Forgot password?
        </Link>
      </div>

      <FormMessage error={state.error ?? linkError} />

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Logging in…" : "Log in"}
      </button>

      <p className="text-center text-sm text-muted">
        New to SkillBridge?{" "}
        <Link href="/signup" className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
