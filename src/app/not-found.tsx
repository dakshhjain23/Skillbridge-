import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

// Shown whenever someone opens a page that doesn't exist yet.
// While we're still building, this also covers pages like /login.
export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">
        This page isn&apos;t here (yet)
      </h1>
      <p className="mt-4 text-muted">
        It may not exist, or it&apos;s still being built.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-lg bg-brand px-5 py-2.5 font-semibold text-white hover:bg-brand-hover dark:text-background"
      >
        Back to home
      </Link>
    </div>
  );
}
