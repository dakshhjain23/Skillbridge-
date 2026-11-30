"use client";

import { useActionState } from "react";
import { addMilestone, type FormState } from "./actions";

const fieldClass =
  "block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

// Client only: add one part to the milestone plan.
export default function MilestoneForm({ contractId, remaining }: { contractId: string; remaining: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addMilestone.bind(null, contractId), {});
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="mt-4 grid gap-3 rounded-xl border border-dashed border-border p-4 sm:grid-cols-[1fr_8rem_10rem_auto] sm:items-end">
      <label className="block">
        <span className="text-xs font-medium text-muted">Milestone name</span>
        <input name="title" required minLength={3} maxLength={120} placeholder="e.g. Homepage design" className={`mt-1 ${fieldClass}`} />
      </label>
      <label className="block">
        <span className="text-xs font-medium text-muted">Amount ($)</span>
        <input
          name="amount"
          type="number"
          required
          min={1}
          step="0.01"
          defaultValue={remaining > 0 ? remaining : undefined}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <label className="block">
        <span className="text-xs font-medium text-muted">Due date (optional)</span>
        <input name="dueDate" type="date" min={today} className={`mt-1 ${fieldClass}`} />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Adding…" : "Add"}
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-red-700 sm:col-span-4 dark:text-red-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
