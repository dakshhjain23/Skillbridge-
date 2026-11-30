import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCategoriesWithSkills } from "@/lib/freelancers";
import { searchOpenProjects } from "@/lib/projects";
import ProjectCard from "@/components/ProjectCard";
import { closeUnansweredProposals, describeReplyRate, getClientReplyRates } from "@/lib/antiGhosting";

export const metadata: Metadata = { title: "Browse projects" };

const fieldClass =
  "block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

// Public page: /projects lists every open project, with search and filters.
// Filters live in the web address (e.g. /projects?category=design-branding),
// so a filtered list can be bookmarked or shared.
export default function BrowseProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Browse projects</h1>
      <p className="mt-2 text-muted">Find work that fits your skills. New projects are added all the time.</p>
      <Suspense fallback={<p className="mt-8 text-muted">Loading projects…</p>}>
        <ProjectResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function ProjectResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = {
    q: first(params.q)?.slice(0, 100) ?? "",
    category: first(params.category) ?? "",
    type: first(params.type) ?? "",
    skill: Number(first(params.skill)) || undefined,
  };

  const supabase = await createClient();
  // Close projects whose client went silent for 14 days before listing.
  await closeUnansweredProposals(supabase);
  const [categories, projects] = await Promise.all([
    getCategoriesWithSkills(supabase),
    searchOpenProjects(supabase, filters),
  ]);
  const replyRates = await getClientReplyRates(
    supabase,
    projects.map((p) => p.clientId),
  );
  const hasFilters = Boolean(filters.q || filters.category || filters.type || filters.skill);

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
      {/* Filters: a plain form that reloads the page with the choices in the address. */}
      <form action="/projects" className="space-y-4 self-start rounded-2xl border border-border p-5">
        <label className="block">
          <span className="text-sm font-medium">Search</span>
          <input name="q" defaultValue={filters.q} placeholder="e.g. website, logo" className={`mt-1 ${fieldClass}`} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Category</span>
          <select name="category" defaultValue={filters.category} className={`mt-1 ${fieldClass}`}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Skill</span>
          <select name="skill" defaultValue={filters.skill ?? ""} className={`mt-1 ${fieldClass}`}>
            <option value="">Any skill</option>
            {categories.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Payment</span>
          <select name="type" defaultValue={filters.type} className={`mt-1 ${fieldClass}`}>
            <option value="">Fixed or hourly</option>
            <option value="fixed">Fixed price</option>
            <option value="hourly">Hourly</option>
          </select>
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background"
          >
            Apply filters
          </button>
          {hasFilters && (
            <Link href="/projects" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface">
              Clear
            </Link>
          )}
        </div>
      </form>

      {/* Results */}
      <section>
        <p className="mb-4 text-sm text-muted">
          {projects.length === 0
            ? "No open projects match."
            : `${projects.length} open ${projects.length === 1 ? "project" : "projects"}`}
        </p>
        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
            <p className="font-semibold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">
              {hasFilters ? "Try removing some filters." : "Check back soon: new projects are posted every day."}
            </p>
          </div>
        ) : (
          <ul className="space-y-4">
            {projects.map((project) => (
              <li key={project.id}>
                <ProjectCard project={project} replyRate={describeReplyRate(replyRates.get(project.clientId))} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
