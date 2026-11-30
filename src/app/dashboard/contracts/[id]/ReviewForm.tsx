"use client";

import { useActionState } from "react";
import { submitReview, type FormState } from "./actions";
import FormMessage from "@/components/FormMessage";

// Star rating + comment, shown once the contract is completed.
export default function ReviewForm({
  contractId,
  revieweeId,
  revieweeName,
}: {
  contractId: string;
  revieweeId: string;
  revieweeName: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitReview.bind(null, contractId, revieweeId),
    {},
  );

  return (
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="text-sm font-medium">How was working with {revieweeName}?</legend>
        {/* 5 star buttons. They're written 5→1 and shown reversed (1→5), so
            "the stars after this one" in the code are the ones to its left on
            screen. That lets choosing or hovering a star light up every star
            before it, using only CSS. */}
        <div className="mt-2 flex flex-row-reverse justify-end gap-1 text-3xl [&>label:has(:checked)_span]:text-amber-500 [&>label:has(:checked)~label_span]:text-amber-500 [&>label:hover_span]:text-amber-400 [&>label:hover~label_span]:text-amber-400">
          {[5, 4, 3, 2, 1].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} required className="peer sr-only" />
              <span
                className="text-border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-brand"
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
              >
                ★
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium">Comment (optional)</span>
        <textarea
          name="comment"
          rows={3}
          maxLength={1000}
          placeholder="What went well? Anything others should know?"
          className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
        />
      </label>
      <FormMessage error={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 dark:text-background"
      >
        {pending ? "Posting…" : "Post review"}
      </button>
    </form>
  );
}
