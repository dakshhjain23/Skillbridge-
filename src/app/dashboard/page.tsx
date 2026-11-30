import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFreelancerProfile } from "@/lib/freelancers";
import { getMatchesForFreelancer } from "@/lib/matching";
import { experienceLabels, formatBudget } from "@/lib/projects";
import { MatchBadge, MatchReasons } from "@/components/MatchScore";
import { isAdmin } from "@/lib/kpis";
import { closeUnansweredProposals, daysLeftToReply, formatWaiting } from "@/lib/antiGhosting";

export const metadata: Metadata = { title: "Dashboard" };

// Private page. src/proxy.ts already sends logged-out visitors to /login;
// we check again here as a second lock on the door.
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      {/* "Password updated" note after resetting a password. */}
      <Suspense fallback={null}>
        <PasswordUpdatedNote searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-muted">Loading your dashboard…</p>}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

async function PasswordUpdatedNote({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { password } = await searchParams;
  if (password !== "updated") return null;
  return (
    <p className="mb-8 rounded-lg border border-green-500/40 bg-green-500/10 px-4 py-3 text-sm text-green-800 dark:text-green-300">
      ✅ Your password has been changed. Use the new one next time you log in.
    </p>
  );
}

// A step either links somewhere (ready now) or says which phase brings it.
type Step = { title: string; text: string; href?: string; phase?: string };

function nextSteps(role: "client" | "freelancer", userId: string, hasFreelancerProfile: boolean): Step[] {
  if (role === "client") {
    return [
      { title: "Post a project", text: "Describe the work, skills needed and your budget.", href: "/dashboard/projects/new" },
      { title: "My projects", text: "See and manage the projects you've posted.", href: "/dashboard/projects" },
      { title: "My contracts", text: "Track hired work, message freelancers and leave reviews.", href: "/dashboard/contracts" },
      {
        title: "See your best matches",
        text: "Open any of your open projects to see the freelancers who fit it best.",
        href: "/dashboard/projects",
      },
    ];
  }
  return [
    hasFreelancerProfile
      ? { title: "Edit your profile", text: "Keep your skills, rate and bio up to date.", href: "/dashboard/profile" }
      : { title: "Complete your profile", text: "Add your skills, experience and hourly rate.", href: "/dashboard/profile" },
    ...(hasFreelancerProfile
      ? [{ title: "View your public profile", text: "See your profile the way clients see it.", href: `/freelancers/${userId}` }]
      : []),
    { title: "Browse projects", text: "Find open projects and send proposals.", href: "/projects" },
    { title: "My proposals", text: "Track the proposals you've sent.", href: "/dashboard/proposals" },
    { title: "My contracts", text: "Your hired work: deliver it, message clients, get reviews.", href: "/dashboard/contracts" },
  ];
}

async function DashboardContent() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login?next=/dashboard");

  const userId = auth.claims.sub;
  const email = auth.claims.email as string | undefined;

  // Read this person's row from the "profiles" table.
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", userId)
    .maybeSingle();

  // If the profiles table hasn't been set up yet, fall back to the details
  // saved with the account at sign-up.
  const meta = (auth.claims.user_metadata ?? {}) as { full_name?: string; role?: string };
  const fullName = profile?.full_name || meta.full_name || email || "there";
  const role: "client" | "freelancer" = (profile?.role ?? meta.role) === "freelancer" ? "freelancer" : "client";
  const profileMissing = Boolean(error) || !profile;

  // Admins get a link to the marketplace KPIs.
  const admin = await isAdmin(supabase);

  // Clients: proposals still waiting for an answer (after applying the
  // 14-day no-reply rule). The database only returns proposals on this
  // client's own projects.
  let waiting: { count: number; oldestCreatedAt: string } | null = null;
  if (role === "client") {
    await closeUnansweredProposals(supabase);
    const { data: pending } = await supabase
      .from("proposals")
      .select("created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (pending && pending.length > 0) waiting = { count: pending.length, oldestCreatedAt: pending[0].created_at };
  }

  // Freelancers: have they filled in their freelancer profile yet?
  let hasFreelancerProfile = false;
  if (role === "freelancer") {
    const { data: details } = await supabase.from("freelancer_details").select("id").eq("id", userId).maybeSingle();
    hasFreelancerProfile = Boolean(details);
  }

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-wider text-brand">
        {role === "client" ? "Client" : "Freelancer"} dashboard
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Welcome, {fullName.split(" ")[0]} 👋</h1>
      <p className="mt-2 text-muted">
        Logged in as {email} ·{" "}
        <Link href="/reset-password" className="text-brand hover:underline">
          Change password
        </Link>
      </p>

      {profileMissing && (
        <p className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          Your profile isn&apos;t saved in the database yet. The &ldquo;profiles&rdquo; table still needs
          to be set up in Supabase (file: <code>supabase/migrations/0001_profiles.sql</code>).
        </p>
      )}

      {waiting && (
        <Link
          href="/dashboard/projects"
          className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 hover:border-amber-500"
        >
          <span>
            <span className="font-semibold">
              ⏳ {waiting.count} {waiting.count === 1 ? "proposal is" : "proposals are"} waiting for your answer.
            </span>{" "}
            <span className="text-sm text-muted">
              The oldest has waited {formatWaiting(waiting.oldestCreatedAt)} and closes in{" "}
              {daysLeftToReply(waiting.oldestCreatedAt)} days. Accept or decline: freelancers see your reply rate.
            </span>
          </span>
          <span className="shrink-0 font-semibold text-brand">Answer →</span>
        </Link>
      )}

      {admin && (
        <Link
          href="/dashboard/insights"
          className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-soft px-5 py-4 hover:border-brand"
        >
          <span>
            <span className="font-semibold text-brand">📊 Marketplace insights</span>{" "}
            <span className="text-sm text-muted">Fill rate, response rate, delivery and match-score health.</span>
          </span>
          <span className="shrink-0 font-semibold text-brand">Open →</span>
        </Link>
      )}

      <h2 className="mt-10 text-lg font-semibold">Your next steps</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {nextSteps(role, userId, hasFreelancerProfile).map((step) => (
          <li key={step.title}>
            {step.href ? (
              // Ready now: the whole card is a link.
              <Link
                href={step.href}
                className="block h-full rounded-xl border border-brand/40 bg-brand-soft p-5 transition-colors hover:border-brand"
              >
                <h3 className="font-semibold text-brand">{step.title} →</h3>
                <p className="mt-1 text-sm text-muted">{step.text}</p>
              </Link>
            ) : (
              <div className="h-full rounded-xl border border-border p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{step.title}</h3>
                  <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs text-muted">
                    Coming in {step.phase}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{step.text}</p>
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* Freelancers with a profile: open projects that fit them best. */}
      {role === "freelancer" && hasFreelancerProfile && (
        <Suspense fallback={<p className="mt-10 text-muted">Finding projects that match you…</p>}>
          <MatchedProjects freelancerId={userId} />
        </Suspense>
      )}
    </>
  );
}

async function MatchedProjects({ freelancerId }: { freelancerId: string }) {
  const supabase = await createClient();
  const me = await getFreelancerProfile(supabase, freelancerId);
  if (!me) return null;
  const matches = await getMatchesForFreelancer(supabase, me, 5);

  return (
    <section className="mt-12">
      <h2 className="text-lg font-semibold">Projects matched to you</h2>
      <p className="mt-1 text-sm text-muted">
        Open projects ranked by how well they fit your skills, experience and rate. Projects you&apos;ve already
        applied to are left out.
      </p>
      {matches.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted">
          No matching open projects right now. Try adding more skills to your{" "}
          <Link href="/dashboard/profile" className="text-brand hover:underline">
            profile
          </Link>
          , or{" "}
          <Link href="/projects" className="text-brand hover:underline">
            browse all projects
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {matches.map(({ project, match }) => (
            <li key={project.id} className="rounded-xl border border-border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/projects/${project.id}`} className="font-semibold hover:text-brand">
                    {project.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {formatBudget(project.budgetType, project.budgetMin, project.budgetMax)} ·{" "}
                    {experienceLabels[project.experienceLevel]}
                  </p>
                </div>
                <MatchBadge score={match.score} />
              </div>
              <MatchReasons match={match} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
