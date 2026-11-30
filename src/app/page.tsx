import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getFreelancerProfilesByIds } from "@/lib/freelancers";
import Stars from "@/components/Stars";

// Category cards link to the "Browse projects" page, pre-filtered.
// (The slugs match the categories table in the database.)
const categories = [
  { slug: "web-development", name: "Web Development", example: "Websites, web apps, e-commerce" },
  { slug: "mobile-apps", name: "Mobile Apps", example: "iOS, Android, cross-platform" },
  { slug: "design-branding", name: "Design & Branding", example: "Logos, UI/UX, brand kits" },
  { slug: "writing-content", name: "Writing & Content", example: "Blogs, copywriting, editing" },
  { slug: "digital-marketing", name: "Digital Marketing", example: "SEO, social media, ads" },
  { slug: "video-animation", name: "Video & Animation", example: "Editing, motion graphics" },
  { slug: "data-ai", name: "Data & AI", example: "Analytics, dashboards, ML" },
  { slug: "business-support", name: "Business Support", example: "Virtual assistants, research" },
];

const clientSteps = [
  { title: "Post a project", text: "Describe the work, the skills you need and your budget." },
  { title: "See your best matches", text: "SkillBridge ranks the freelancers who fit your project best." },
  { title: "Hire and work together", text: "Accept a proposal, message each other and approve the work." },
];

const freelancerSteps = [
  { title: "Build your profile", text: "Add your skills, experience, rate and past work." },
  { title: "Get matched", text: "See open projects that suit your skills and rate." },
  { title: "Send proposals, get reviews", text: "Win work, deliver it and build your rating." },
];

// These match the real scoring rules in src/lib/matching/score.ts.
const matchFactors = [
  {
    label: "Skills · 45%",
    text: "The project's required skills the freelancer has. Skills proven on a completed SkillBridge project count more than skills just listed.",
  },
  {
    label: "Track record · 20%",
    text: "Projects completed here, on-time delivery and reviews. Newcomers start neutral, not at zero.",
  },
  { label: "Budget · 15%", text: "Whether the freelancer's hourly rate fits the client's budget." },
  { label: "Experience · 10%", text: "Years of experience compared with the level the project needs." },
  { label: "Category · 10%", text: "Whether they work in the same area as the project." },
];

export default function Home() {
  return (
    <>
      {/* Hero: the big welcome section at the top */}
      <section className="bg-brand-soft">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <p className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand">
            Freelance marketplace · Smart matching
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            The right freelancer for every project, matched in seconds.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">
            Post your project and SkillBridge ranks the freelancers whose skills, experience and rates fit what you
            need. Freelancers find work that suits them, without scrolling through endless listings.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/signup?role=client"
              className="rounded-lg bg-brand px-6 py-3 text-center font-semibold text-white hover:bg-brand-hover dark:text-background"
            >
              I want to hire
            </Link>
            <Link
              href="/signup?role=freelancer"
              className="rounded-lg border border-border bg-background px-6 py-3 text-center font-semibold hover:bg-surface"
            >
              I want to work
            </Link>
            <Link href="/projects" className="px-2 py-3 text-center font-semibold text-brand hover:underline">
              Browse open projects →
            </Link>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section id="categories" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Popular categories</h2>
        <p className="mt-2 text-muted">Find work or talent for almost any kind of project.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={`/projects?category=${category.slug}`}
                className="block h-full rounded-xl border border-border p-5 transition-colors hover:border-brand"
              >
                <h3 className="font-semibold">{category.name}</h3>
                <p className="mt-1 text-sm text-muted">{category.example}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Featured freelancers (from the database) */}
      <Suspense fallback={null}>
        <FeaturedFreelancers />
      </Suspense>

      {/* How it works: one column for clients, one for freelancers */}
      <section id="how-it-works" className="scroll-mt-20 bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How it works</h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <StepList heading="For clients" steps={clientSteps} />
            <StepList heading="For freelancers" steps={freelancerSteps} />
          </div>
        </div>
      </section>

      {/* Matching explanation */}
      <section id="matching" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How matching works</h2>
        <p className="mt-2 max-w-2xl text-muted">
          Every freelancer gets a match score from 0 to 100 for each project, with the reasons spelled out, so you
          can see exactly why someone is a good fit.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {matchFactors.map((factor) => (
            <li key={factor.label} className="rounded-xl border border-border p-6">
              <h3 className="font-semibold text-brand">{factor.label}</h3>
              <p className="mt-2 text-sm text-muted">{factor.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// Up to 4 available freelancers who've completed their profile.
// Hidden entirely if there aren't any yet.
async function FeaturedFreelancers() {
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("freelancer_details")
    .select("id")
    .eq("is_available", true)
    .order("updated_at", { ascending: false })
    .limit(4);
  const freelancers = await getFreelancerProfilesByIds(supabase, (rows ?? []).map((r) => r.id as string));
  if (freelancers.length === 0) return null;

  // Average star rating for each of them.
  const { data: ratingRows } = await supabase
    .from("reviews")
    .select("reviewee_id, rating")
    .in("reviewee_id", freelancers.map((f) => f.id));
  const ratings = new Map<string, number[]>();
  for (const r of ratingRows ?? []) {
    ratings.set(r.reviewee_id, [...(ratings.get(r.reviewee_id) ?? []), r.rating]);
  }

  return (
    <section className="mx-auto max-w-6xl px-4 pb-16">
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Featured freelancers</h2>
      <p className="mt-2 text-muted">Talented people ready for their next project.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {freelancers.map((f) => {
          const list = ratings.get(f.id) ?? [];
          const average = list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
          const initials = f.fullName.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
          return (
            <li key={f.id}>
              <Link
                href={`/freelancers/${f.id}`}
                className="flex h-full flex-col rounded-xl border border-border p-5 transition-colors hover:border-brand"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">
                    {initials || "?"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{f.fullName}</p>
                    <p className="text-xs text-muted">
                      {f.hourlyRate !== null ? `$${f.hourlyRate}/hr` : "Rate not set"}
                      {f.category ? ` · ${f.category.name}` : ""}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-muted">{f.headline}</p>
                <p className="mt-auto pt-3 text-xs">
                  {average !== null ? (
                    <>
                      <Stars rating={average} /> {average.toFixed(1)}{" "}
                      <span className="text-muted">({list.length})</span>
                    </>
                  ) : (
                    <span className="text-muted">New on SkillBridge</span>
                  )}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// A small reusable piece: a heading plus a numbered list of steps.
function StepList({ heading, steps }: { heading: string; steps: { title: string; text: string }[] }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{heading}</h3>
      <ol className="mt-4 space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white dark:text-background">
              {index + 1}
            </span>
            <div>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
