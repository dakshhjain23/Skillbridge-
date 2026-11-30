import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Links in SkillBridge emails ("confirm your email", "reset your password")
// bring people here with a one-time ?code=... . We swap that code for a
// login session, then send them on:
//   - to ?next=... if given (e.g. /reset-password), or
//   - to their dashboard.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "";
  // Only allow pages on our own site (e.g. "/reset-password").
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.error("[auth/callback]", error.code, error.message);
  }

  // A broken or expired reset link: offer to send a new one.
  if (next === "/reset-password") return NextResponse.redirect(`${origin}/reset-password`);
  return NextResponse.redirect(`${origin}/login?error=link`);
}
