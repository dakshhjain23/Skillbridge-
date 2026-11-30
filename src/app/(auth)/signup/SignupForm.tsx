"use client";

// "use client" = this part runs in the browser, so it can react instantly
// (show "Creating account…", show errors) while the server does the work.

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signUp, type AuthFormState } from "../actions";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";

const roles = [
  { value: "client", title: "I want to hire", text: "Post projects and find freelancers" },
  { value: "freelancer", title: "I want to work", text: "Create a profile and apply to projects" },
];

export default function SignupForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(signUp, {});

  // The home page buttons link to /signup?role=client or ?role=freelancer,
  // so we can pre-select the right option.
  const roleFromLink = useSearchParams().get("role");
  const selectedRole = state.values?.role ?? roleFromLink ?? "";

  // After a successful sign-up that needs email confirmation, hide the form.
  if (state.message) return <FormMessage message={state.message} />;

  return (
    <form action={formAction} className="space-y-5">
      <fieldset>
        <legend className="text-sm font-medium">How will you use SkillBridge?</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {roles.map((role) => (
            <label
              key={role.value}
              className="cursor-pointer rounded-xl border border-border p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
            >
              <input
                type="radio"
                name="role"
                value={role.value}
                defaultChecked={selectedRole === role.value}
                required
                className="sr-only"
              />
              <span className="block text-sm font-semibold">{role.title}</span>
              <span className="mt-0.5 block text-xs text-muted">{role.text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormField label="Full name" name="fullName" autoComplete="name" defaultValue={state.values?.fullName} />
      <FormField label="Email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters."
      />

      <FormMessage error={state.error} />

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
