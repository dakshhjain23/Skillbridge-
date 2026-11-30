"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type AuthFormState } from "../actions";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";

export default function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});

  // Once the email is sent, show the message instead of the form.
  if (state.message) {
    return (
      <div className="space-y-5">
        <FormMessage message={state.message} />
        <Link href="/login" className="block text-center text-sm font-medium text-brand hover:underline">
          ← Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        hint="The email you signed up with."
      />
      <FormMessage error={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <p className="text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
