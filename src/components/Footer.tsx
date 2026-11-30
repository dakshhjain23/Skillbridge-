import Link from "next/link";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold text-foreground">SkillBridge</span>
          {" · "}Freelance talent, smartly matched.
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li>
            <Link href="/projects" className="hover:text-foreground">
              Browse projects
            </Link>
          </li>
          <li>
            <Link href="/#how-it-works" className="hover:text-foreground">
              How it works
            </Link>
          </li>
          <li>
            <Link href="/#matching" className="hover:text-foreground">
              Matching
            </Link>
          </li>
          <li>
            <Link href="/trust" className="hover:text-foreground">
              Trust &amp; numbers
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
