import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { getCategoriesWithSkills } from "@/lib/freelancers";
import ProjectForm from "./ProjectForm";

export const metadata: Metadata = { title: "Post a project" };

export default function NewProjectPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/dashboard/projects" className="text-sm text-muted hover:text-foreground">
        ← My projects
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Post a project</h1>
      <p className="mt-2 text-muted">Tell freelancers what you need. It takes about 3 minutes.</p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <NewProjectContent />
        </Suspense>
      </div>
    </div>
  );
}

async function NewProjectContent() {
  const supabase = await createClient();
  const viewer = await getViewer(supabase);
  if (!viewer) redirect("/login?next=/dashboard/projects/new");

  if (viewer.role !== "client") {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        Only clients can post projects. As a freelancer, you&apos;ll be able to browse and apply to projects in
        Phase 5.
      </p>
    );
  }

  const categories = await getCategoriesWithSkills(supabase);
  // Today's date (YYYY-MM-DD), so the deadline picker can't choose the past.
  const today = new Date().toISOString().slice(0, 10);

  return <ProjectForm categories={categories} today={today} />;
}
