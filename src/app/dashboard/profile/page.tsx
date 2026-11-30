import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCategoriesWithSkills, getFreelancerProfile } from "@/lib/freelancers";
import FreelancerProfileForm from "./FreelancerProfileForm";

export const metadata: Metadata = { title: "Edit my profile" };

// Private page (src/proxy.ts protects everything under /dashboard).
export default function EditProfilePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Your freelancer profile</h1>
      <p className="mt-2 text-muted">This is what clients see when they find you on SkillBridge.</p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted">Loading your profile…</p>}>
          <EditProfileContent />
        </Suspense>
      </div>
    </div>
  );
}

async function EditProfileContent() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/login?next=/dashboard/profile");

  const { data: me } = await supabase.from("profiles").select("full_name, role").eq("id", userId).maybeSingle();

  // Only freelancers have this kind of profile.
  if (me?.role !== "freelancer") {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        Freelancer profiles are for people who signed up with &ldquo;I want to work&rdquo;. As a client,
        you&apos;ll be able to post projects in Phase 4.
      </p>
    );
  }

  // Load the category/skill lists and any profile saved before, at the same time.
  const [categories, profile] = await Promise.all([
    getCategoriesWithSkills(supabase),
    getFreelancerProfile(supabase, userId),
  ]);

  return (
    <FreelancerProfileForm userId={userId} fullName={me.full_name} profile={profile} categories={categories} />
  );
}
