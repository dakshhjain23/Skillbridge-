import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { formatBudget, formatDate, getClientProjects } from "@/lib/projects";
import { setProjectOpen } from "./actions";
import ProjectStatusBadge from "@/components/ProjectStatusBadge";

export const metadata: Metadata = { title: "My projects" };

export default function MyProjectsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Back to dashboard
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">My projects</h1>
        <Link
          href="/dashboard/projects/new"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background"
        >
          + Post a project
        </Link>
      </div>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted">Loading your projects…</p>}>
          <ProjectList />
        </Suspense>
      </div>
    </div>
  );
}

async function ProjectList() {
  const supabase = await createClient();
  const viewer = await getViewer(supabase);
  if (!viewer) redirect("/login?next=/dashboard/projects");

  if (viewer.role !== "client") {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        Only clients post projects. Freelancers will be able to browse projects in Phase 5.
      </p>
    );
  }

  const projects = await getClientProjects(supabase, viewer.id);

  // Count the proposals waiting for a reply on each project.
  // (The database only returns proposals on this client's own projects.)
  const { data: proposalRows } = await supabase.from("proposals").select("project_id").eq("status", "pending");
  const pendingCount = new Map<string, number>();
  for (const row of proposalRows ?? []) {
    pendingCount.set(row.project_id, (pendingCount.get(row.project_id) ?? 0) + 1);
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
        <p className="text-lg font-semibold">No projects yet</p>
        <p className="mt-1 text-muted">Post your first project and we&apos;ll help you find the right freelancer.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {projects.map((project) => {
        const isOpen = project.status === "open";
        // Pre-fill the button's action with this project's id and new state.
        const toggle = setProjectOpen.bind(null, project.id, !isOpen);
        const canToggle = project.status === "open" || project.status === "cancelled";

        return (
          <li key={project.id} className="rounded-xl border border-border p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/projects/${project.id}`} className="font-semibold hover:text-brand">
                    {project.title}
                  </Link>
                  <ProjectStatusBadge status={project.status} />
                  {(pendingCount.get(project.id) ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                      {pendingCount.get(project.id)} new{" "}
                      {pendingCount.get(project.id) === 1 ? "proposal" : "proposals"}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {formatBudget(project.budgetType, project.budgetMin, project.budgetMax)} · Posted{" "}
                  {formatDate(project.createdAt)}
                  {project.deadline && ` · Due ${formatDate(project.deadline)}`}
                </p>
                <p className="mt-2 text-sm text-muted">{project.skills.map((s) => s.name).join(", ")}</p>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Link href={`/projects/${project.id}`} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface">
                  View
                </Link>
                {canToggle && (
                  <form action={toggle}>
                    <button type="submit" className="rounded-md border border-border px-3 py-1.5 hover:bg-surface">
                      {isOpen ? "Close" : "Reopen"}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
