"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { sendProposal, type ProposalFormState } from "./actions";
import FormField from "@/components/FormField";
import FormMessage from "@/components/FormMessage";

export default function ProposalForm({
  projectId,
  budgetType,
  budgetHint,
}: {
  projectId: string;
  budgetType: "fixed" | "hourly";
  budgetHint: string; // e.g. "$1,500 – $2,500"
}) {
  const [state, formAction, pending] = useActionState<ProposalFormState, FormData>(sendProposal, {});

  // Send the form ourselves so typed text stays if something needs fixing.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-5">
      <input type="hidden" name="projectId" value={projectId} />
      <label className="block">
        <span className="text-sm font-medium">Why are you a good fit?</span>
        <textarea
          name="coverLetter"
          rows={6}
          required
          minLength={50}
          maxLength={3000}
          placeholder="Introduce yourself, mention similar work you've done, and explain how you'd approach this project."
          className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
        />
        <span className="mt-1 block text-xs text-muted">At least 50 characters.</span>
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label={budgetType === "hourly" ? "Your hourly rate (USD)" : "Your price for the project (USD)"}
          name="bidAmount"
          type="number"
          hint={`The client's budget: ${budgetHint}`}
          inputProps={{ min: 1, max: 1000000, step: 1 }}
        />
        <FormField
          label="Delivery time (days)"
          name="deliveryDays"
          type="number"
          required={false}
          hint="Optional. How many days you need."
          inputProps={{ min: 1, max: 365, step: 1 }}
        />
      </div>
      <FormMessage error={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand px-6 py-2.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Sending…" : "Send proposal"}
      </button>
    </form>
  );
}
