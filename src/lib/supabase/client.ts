import { createBrowserClient } from "@supabase/ssr";

// Supabase helper for code that runs IN THE BROWSER
// (components that start with "use client", e.g. forms and buttons).
//
// Usage:
//   const supabase = createClient();
//   const { data } = await supabase.from("projects").select();
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
