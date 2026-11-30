"use client";

import { useActionState } from "react";
import { explainMatchAction, type ExplainState } from "./aiActions";

// The "Explain with AI" button on a match card. Shows "Thinking…" while
// Claude writes, and a friendly message if something goes wrong.
export default function ExplainButton({
  projectId,
  freelancerId,
  label = "✨ Explain with AI",
}: {
  projectId: string;
  freelancerId: string;
  label?: string;
}) {
  const [state, action, pending] = useActionState<ExplainState>(
    explainMatchAction.bind(null, projectId, freelancerId),
    {},
  );

  return (
    <form action={action} className="mt-4">
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-brand/50 px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-60"
      >
        {pending ? "Thinking…" : label}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
