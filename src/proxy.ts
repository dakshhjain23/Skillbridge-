import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// The "proxy" runs before EVERY page loads (Next.js 16's new name for
// "middleware"). It does two jobs:
//   1. Keeps the visitor's login fresh (logins expire every hour and get
//      quietly renewed here).
//   2. Acts as a doorman: private pages need a login, and logged-in
//      people don't need to see the log-in / sign-up pages.

// Pages that need a login. Anything starting with these paths is private.
const PRIVATE_PAGES = ["/dashboard"];
// Pages that logged-in people get sent away from.
const LOGGED_OUT_ONLY_PAGES = ["/login", "/signup", "/forgot-password"];

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  // Without keys there's nothing to check; let the page load normally.
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // Pass renewed login cookies to the page AND back to the browser.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // Checks the login (and renews it if needed). Don't put code between
  // createServerClient and this line.
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  const path = request.nextUrl.pathname;
  const startsWithAny = (list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));

  if (!isLoggedIn && startsWithAny(PRIVATE_PAGES)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", path); // come back here after logging in
    return redirectKeepingCookies(loginUrl, response);
  }

  if (isLoggedIn && startsWithAny(LOGGED_OUT_ONLY_PAGES)) {
    return redirectKeepingCookies(new URL("/dashboard", request.url), response);
  }

  return response;
}

// A redirect that still carries any renewed login cookies.
function redirectKeepingCookies(to: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(to);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  // Run on every page, but skip images, styles and other static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
