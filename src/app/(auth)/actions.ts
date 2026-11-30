"use server";

// "Server Actions": code that runs on the server when a form is submitted.
// The browser sends the form, this code talks to Supabase, and the
// result (an error message, or a redirect) goes back to the page.

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error?: string;
  message?: string;
  // What the person typed, so the form can be refilled after an error.
  values?: { fullName?: string; email?: string; role?: string };
};

// Turn Supabase's technical error messages into friendly ones.
function friendlyError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Wrong email or password.";
  if (m.includes("already registered")) return "An account with this email already exists. Try logging in instead.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. Check your inbox for the link.";
  if (m.includes("email address") && m.includes("invalid")) return "That email address isn't accepted. Please use a real email address.";
  if (m.includes("rate limit")) return "Too many attempts. Please wait a few minutes and try again.";
  if (m.includes("password")) return message; // already readable, e.g. "Password should be..."
  return "Something went wrong. Please try again.";
}

// Only allow redirects to pages on our own site (e.g. "/dashboard").
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "");
  const values = { fullName, email, role };

  // Check the form before asking Supabase.
  if (role !== "client" && role !== "freelancer") {
    return { error: "Please choose whether you want to hire or to work.", values };
  }
  if (!fullName) return { error: "Please enter your name.", values };
  if (password.length < 8) return { error: "Your password needs at least 8 characters.", values };

  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Saved with the account; the database copies it into "profiles".
      data: { full_name: fullName, role },
      // Where the "confirm your email" link sends people back to.
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });

  if (error) {
    // Full details go to the terminal running `npm run dev`, for debugging.
    console.error("[signUp] Supabase error:", error.code, error.message);
    return { error: friendlyError(error.message), values };
  }

  // Supabase hides whether an email is already used; this is the tell-tale sign.
  if (data.user && data.user.identities?.length === 0) {
    return { error: friendlyError("already registered"), values };
  }

  // Email confirmation is OFF: the person is logged in straight away.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  // Email confirmation is ON: they must click the link in their inbox first.
  return {
    message: `Almost done! We sent a confirmation link to ${email}. Click it to activate your account.`,
  };
}

export async function logIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    console.error("[logIn] Supabase error:", error.code, error.message);
    return { error: friendlyError(error.message), values: { email } };
  }

  revalidatePath("/", "layout");
  redirect(safeNext(formData.get("next")));
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

// ---------- Forgot password ----------

// Step 1: "Email me a reset link".
// Supabase emails a one-time link. Clicking it logs the person in (through
// /auth/callback) and lands them on /reset-password to choose a new password.
export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Please enter your email address." };

  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    console.error("[requestPasswordReset] Supabase error:", error.code, error.message);
    if (error.message.toLowerCase().includes("rate limit")) {
      return { error: friendlyError(error.message), values: { email } };
    }
  }

  // Same message whether or not the email has an account, so nobody can use
  // this form to find out who is signed up.
  return {
    message: `If ${email} has a SkillBridge account, we've sent it a link to reset your password. Open it in this same browser. It may take a minute, so check your spam folder too.`,
  };
}

// Step 2: choose a new password (the person is logged in by the email link).
// Also works as "change password" for anyone already logged in.
export async function updatePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) return { error: "Your password needs at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) {
    return { error: "Your reset link has expired. Please request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("[updatePassword] Supabase error:", error.code, error.message);
    if (error.code === "same_password") return { error: "Please choose a password you haven't used before." };
    return { error: friendlyError(error.message) };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard?password=updated");
}
