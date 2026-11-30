"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { sendMessage, type FormState } from "./actions";

// The "type a message" box. After sending, React clears the box
// automatically. The page also checks for new messages every 15 seconds.
export default function MessageComposer({ contractId }: { contractId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendMessage.bind(null, contractId), {});
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <form action={action} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="flex-1">
        <span className="sr-only">Message</span>
        <textarea
          name="body"
          rows={2}
          required
          maxLength={2000}
          placeholder="Write a message…"
          className="block w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Sending…" : "Send"}
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-red-700 sm:basis-full dark:text-red-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
