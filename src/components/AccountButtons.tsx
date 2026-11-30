import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { logOut } from "@/app/(auth)/actions";

// Right side of the navbar. Logged out: "Log in" + "Join".
// Logged in: "Dashboard" + "Log out".
export default async function AccountButtons() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  if (isLoggedIn) {
    return (
      <div className="flex items-center gap-2 text-sm font-medium">
        <Link href="/dashboard" className="rounded-md px-3 py-2 hover:bg-surface">
          Dashboard
        </Link>
        <form action={logOut}>
          <button type="submit" className="rounded-md border border-border px-3 py-2 hover:bg-surface">
            Log out
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm font-medium">
      <Link href="/login" className="rounded-md px-3 py-2 hover:bg-surface">
        Log in
      </Link>
      <Link
        href="/signup"
        className="rounded-md bg-brand px-3 py-2 text-white hover:bg-brand-hover dark:text-background"
      >
        Join
      </Link>
    </div>
  );
}
