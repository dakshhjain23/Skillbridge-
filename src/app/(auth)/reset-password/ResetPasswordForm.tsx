"use client";

import { useActionState } from "react";
import { updatePassword, type AuthFormState } from "../actions";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";

export default function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(updatePassword, {});

  return (
    <form action={formAction} className="space-y-5">
      <FormField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters."
        inputProps={{ minLength: 8 }}
      />
      <FormField
        label="Type it again"
        name="confirm"
        type="password"
        autoComplete="new-password"
        inputProps={{ minLength: 8 }}
      />
      <FormMessage error={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
