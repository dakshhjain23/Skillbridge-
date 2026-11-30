import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

// Supabase helper for code that runs ON THE SERVER
// (pages, layouts, Server Actions, Route Handlers).
//
// It reads the visitor's login cookies, so Supabase knows who is asking.
// Create a new one for every request; don't share it between visitors.
//
// Usage:
//   const supabase = await createClient();
//   const { data } = await supabase.from("projects").select();
//
// Note: this project uses Next.js "Cache Components". Any component that
// calls this must sit inside a <Suspense> boundary (see /supabase-test).
export async function createClient() {
  // Supabase data is personal and changes all the time, so always fetch it
  // for the actual visitor (never at build time). Supabase also checks the
  // clock to see if a login has expired, which Next.js only allows here.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Pages can't change cookies, only Server Actions and Route
            // Handlers can. That's fine: src/proxy.ts refreshes login
            // cookies on every request instead.
          }
        },
      },
    },
  );
}
