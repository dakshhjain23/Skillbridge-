import Link from "next/link";
import { Suspense } from "react";
import AccountButtons from "./AccountButtons";

// Links shown in the middle of the navbar.
// "/#..." links jump to a section on the home page.
const navLinks = [
  { href: "/projects", label: "Browse projects" },
  { href: "/#categories", label: "Categories" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/trust", label: "Trust & numbers" },
];

export default function Navbar() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        {/* Logo */}
        <Link href="/" className="text-xl font-bold tracking-tight">
          Skill<span className="text-brand">Bridge</span>
        </Link>

        {/* Middle links (hidden on small phones to save space) */}
        <ul className="hidden items-center gap-6 text-sm text-muted md:flex">
          {navLinks.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="hover:text-foreground">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Account buttons depend on who's logged in, so they load
            separately (Suspense) while the rest of the navbar shows at once. */}
        <Suspense fallback={<div className="h-9 w-32" />}>
          <AccountButtons />
        </Suspense>
      </nav>

      {/* Phones: the same links in a second row (the row above hides them
          to make room). Scrolls sideways if the screen is very narrow. */}
      <ul className="flex gap-5 overflow-x-auto border-t border-border px-4 py-2 text-sm text-muted md:hidden">
        {navLinks.map((link) => (
          <li key={link.href} className="shrink-0">
            <Link href={link.href} className="hover:text-foreground">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </header>
  );
}
