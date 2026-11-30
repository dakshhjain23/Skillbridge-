"use client";

import { useActionState } from "react";
import { addCriterion, type FormState } from "./actions";

// Client only: add one "done when…" point to a milestone in the plan.
export default function CriterionForm({ milestoneId, contractId }: { milestoneId: string; contractId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    addCriterion.bind(null, milestoneId, contractId),
    {},
  );
  return (
    <form action={action} className="mt-2">
      <div className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30">
          <span className="shrink-0 text-xs font-medium text-muted">Done when</span>
          <input
            name="text"
            required
            minLength={5}
            maxLength={300}
            placeholder="e.g. the homepage loads in under 2 seconds on mobile"
            className="w-full bg-transparent py-1.5 text-sm outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
