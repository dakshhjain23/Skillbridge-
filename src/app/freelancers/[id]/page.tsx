import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFreelancerProfile } from "@/lib/freelancers";
import { getReviewsFor } from "@/lib/contracts";
import { getTrackRecords } from "@/lib/trackRecord";
import { formatDate } from "@/lib/projects";
import Stars from "@/components/Stars";

export const metadata: Metadata = { title: "Freelancer profile" };

// Public page: anyone (even logged-out visitors) can see a freelancer's
// profile at /freelancers/<their id>.
export default function FreelancerPage({ params }: PageProps<"/freelancers/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      {/* The id comes from the web address, so the profile loads inside Suspense. */}
      <Suspense fallback={<p className="text-muted">Loading profile…</p>}>
        <FreelancerProfileView params={params} />
      </Suspense>
    </div>
  );
}

async function FreelancerProfileView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const profile = await getFreelancerProfile(supabase, id);
  if (!profile) notFound();

  // Is the visitor looking at their own profile? Then show an "Edit" button.
  // (Reviews load at the same time.)
  const [{ data: auth }, { reviews, average }] = await Promise.all([
    supabase.auth.getClaims(),
    getReviewsFor(supabase, profile.id),
  ]);
  const isOwner = auth?.claims?.sub === profile.id;
  const track = (await getTrackRecords(supabase, [profile.id])).get(profile.id);
  const proven = new Set(track?.provenSkillIds ?? []);

  const initials = profile.fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <article>
      {/* Header */}
      <header className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xl font-bold text-brand">
          {initials || "?"}
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{profile.fullName || "Freelancer"}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                profile.isAvailable
                  ? "bg-green-500/15 text-green-700 dark:text-green-300"
                  : "bg-surface text-muted"
              }`}
            >
              {profile.isAvailable ? "Available for work" : "Not taking new work"}
            </span>
          </div>
          <p className="mt-2 text-lg text-muted">{profile.headline}</p>
          <p className="mt-2 flex items-center gap-2 text-sm">
            {average !== null ? (
              <>
                <Stars rating={average} />
                <span className="font-semibold">{average.toFixed(1)}</span>
                <span className="text-muted">
                  ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})
                </span>
              </>
            ) : (
              <span className="text-muted">No reviews yet</span>
            )}
          </p>
          {/* Track record: what they've actually delivered on SkillBridge. */}
          <p className="mt-1 text-sm text-muted">
            {track && track.completedCount > 0 ? (
              <>
                <span className="font-medium text-foreground">
                  {track.completedCount} {track.completedCount === 1 ? "project" : "projects"} completed
                </span>
                {track.withDeadlineCount > 0 &&
                  ` · ${Math.round((track.onTimeCount / track.withDeadlineCount) * 100)}% on time`}
                {track.repeatClients > 0 &&
                  ` · rehired by ${track.repeatClients} ${track.repeatClients === 1 ? "client" : "clients"}`}
              </>
            ) : (
              "New on SkillBridge: no completed projects yet"
            )}
          </p>
          {isOwner && (
            <Link
              href="/dashboard/profile"
              className="mt-4 inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Edit my profile
            </Link>
          )}
        </div>
      </header>

      {/* Key facts */}
      <dl className="mt-10 grid gap-4 sm:grid-cols-3">
        <Fact label="Hourly rate" value={profile.hourlyRate !== null ? `$${profile.hourlyRate}/hr` : "Not set"} />
        <Fact
          label="Experience"
          value={
            profile.yearsExperience === null
              ? "Not set"
              : `${profile.yearsExperience} ${profile.yearsExperience === 1 ? "year" : "years"}`
          }
        />
        <Fact label="Category" value={profile.category?.name ?? "Not set"} />
      </dl>

      {/* Skills */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold">Skills</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {profile.skills.map((skill) => (
            <li
              key={skill.id}
              title={proven.has(skill.id) ? "Used on a completed SkillBridge project" : "Listed on their profile"}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                proven.has(skill.id) ? "bg-green-500/15 text-green-700 dark:text-green-300" : "bg-brand-soft text-brand"
              }`}
            >
              {proven.has(skill.id) && "✓ "}
              {skill.name}
            </li>
          ))}
        </ul>
        {proven.size > 0 && (
          <p className="mt-2 text-xs text-muted">✓ = proven on a completed SkillBridge project</p>
        )}
      </section>

      {/* Bio */}
      {profile.bio && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">About</h2>
          {/* whitespace-pre-line keeps the line breaks the freelancer typed */}
          <p className="mt-3 whitespace-pre-line leading-7 text-muted">{profile.bio}</p>
        </section>
      )}

      {/* Reviews from clients */}
      {reviews.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Reviews</h2>
          <ul className="mt-3 space-y-4">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars rating={r.rating} />
                  <span className="text-sm font-medium">{r.reviewerName}</span>
                  <span className="text-xs text-muted">{formatDate(r.createdAt)}</span>
                </div>
                {r.comment && <p className="mt-2 whitespace-pre-line text-sm text-muted">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Portfolio */}
      {profile.portfolioUrl && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Portfolio</h2>
          <a
            href={profile.portfolioUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="mt-2 inline-block break-all text-brand hover:underline"
          >
            {profile.portfolioUrl}
          </a>
        </section>
      )}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}
