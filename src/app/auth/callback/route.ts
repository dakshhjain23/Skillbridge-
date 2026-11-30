import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// When someone clicks "confirm your email" in their inbox, Supabase sends
// them here with a one-time ?code=... . We swap that code for a login
// session, then send them to their dashboard.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/dashboard`);
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
