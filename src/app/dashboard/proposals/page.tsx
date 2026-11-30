import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { getFreelancerProposals } from "@/lib/proposals";
import { formatBudget, formatDate } from "@/lib/projects";
import ProposalStatusBadge from "@/components/ProposalStatusBadge";
import { closeUnansweredProposals, REPLY_WINDOW_DAYS, replyDeadline } from "@/lib/antiGhosting";

export const metadata: Metadata = { title: "My proposals" };

export default function MyProposalsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Back to dashboard
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">My proposals</h1>
        <Link
          href="/projects"
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background"
        >
          Browse projects
        </Link>
      </div>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted">Loading your proposals…</p>}>
          <ProposalList />
        </Suspense>
      </div>
    </div>
  );
}

async function ProposalList() {
  const supabase = await createClient();
  const viewer = await getViewer(supabase);
  if (!viewer) redirect("/login?next=/dashboard/proposals");

  if (viewer.role !== "freelancer") {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        Proposals are sent by freelancers. As a client, you&apos;ll find proposals on each of{" "}
        <Link href="/dashboard/projects" className="text-brand hover:underline">
          your projects
        </Link>
        .
      </p>
    );
  }

  // Apply the 14-day no-reply rule first, so statuses are up to date.
  await closeUnansweredProposals(supabase);
  const proposals = await getFreelancerProposals(supabase, viewer.id);

  if (proposals.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
        <p className="text-lg font-semibold">No proposals yet</p>
        <p className="mt-1 text-muted">Find a project you like and send your first proposal.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {proposals.map((p) => (
        <li key={p.id} className="rounded-xl border border-border p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {p.project ? (
              <Link href={`/projects/${p.project.id}`} className="font-semibold hover:text-brand">
                {p.project.title}
              </Link>
            ) : (
              <span className="font-semibold text-muted">Project no longer available</span>
            )}
            <ProposalStatusBadge status={p.status} viewer="freelancer" />
          </div>
          <p className="mt-1 text-sm text-muted">
            Your bid: {formatBudget(p.project?.budgetType ?? "fixed", p.bidAmount, p.bidAmount)}
            {p.deliveryDays && ` · ${p.deliveryDays} days`} · Sent {formatDate(p.createdAt)}
          </p>
          {p.status === "pending" && (
            <p className="mt-1 text-xs text-muted">
              Closes automatically if there&apos;s no answer by{" "}
              {formatDate(replyDeadline(p.createdAt).toISOString())}.
            </p>
          )}
          {p.status === "expired" && (
            <p className="mt-1 text-xs text-muted">
              {p.project?.closedForNoReply
                ? `The client didn't answer anyone within ${REPLY_WINDOW_DAYS} days, so the project was closed.`
                : p.project?.status === "cancelled"
                  ? "The client closed the project without choosing anyone."
                  : "Closed without an answer from the client."}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
