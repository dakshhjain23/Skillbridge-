"use client"; // Error screens must run in the browser.

import Link from "next/link";
import { useEffect } from "react";

// Shown instead of a page when something unexpected goes wrong
// (for example the database is briefly unreachable). Visitors keep the
// navbar and footer, and can try again without reloading everything.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Shows up in the browser console to help with debugging.
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-semibold text-brand">Something went wrong</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Sorry, this page didn&apos;t load</h1>
      <p className="mt-4 text-muted">
        It&apos;s probably a temporary hiccup. Please try again in a moment.
      </p>
      <div className="mt-8 flex gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-brand px-5 py-2.5 font-semibold text-white hover:bg-brand-hover dark:text-background"
        >
          Try again
        </button>
        <Link href="/" className="rounded-lg border border-border px-5 py-2.5 font-semibold hover:bg-surface">
          Back to home
        </Link>
      </div>
    </div>
  );
}
