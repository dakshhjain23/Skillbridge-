"use client";

import { useActionState, useState } from "react";
import type { Criterion } from "@/lib/milestones";
import { requestMilestoneChanges, type FormState } from "./actions";

// Client only: send a delivered milestone back, saying which "done when"
// points aren't met and/or what needs changing. Hidden behind a button so
// "Approve" stays the easy, obvious choice when the work is fine.
export default function ChangeRequestForm({
  milestoneId,
  contractId,
  criteria,
}: {
  milestoneId: string;
  contractId: string;
  criteria: Criterion[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(
    requestMilestoneChanges.bind(null, milestoneId, contractId),
    {},
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm hover:bg-surface"
      >
        Ask for changes
      </button>
    );
  }

  return (
    <form action={action} className="mt-2 w-full space-y-3 rounded-xl border border-border bg-background p-4">
      {criteria.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium">Which done-when points aren&apos;t met yet?</legend>
          <ul className="mt-2 space-y-1.5">
            {criteria.map((k) => (
              <li key={k.id}>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="unmet" value={k.id} className="mt-1" />
                  <span>{k.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <label className="block">
        <span className="text-sm font-medium">
          {criteria.length > 0 ? "Anything else? (optional)" : "What needs changing?"}
        </span>
        <textarea
          name="note"
          rows={3}
          maxLength={1000}
          placeholder="Be specific: what's wrong and what would make it right."
          className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
        />
      </label>
      {state.error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
        >
          {pending ? "Sending…" : "Send back for changes"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface">
          Cancel
        </button>
      </div>
    </form>
  );
}
