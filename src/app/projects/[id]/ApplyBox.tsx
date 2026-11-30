import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMyProposalForProject } from "@/lib/proposals";
import { formatBudget, formatDate, type Project } from "@/lib/projects";
import { withdrawProposal } from "./actions";
import ProposalForm from "./ProposalForm";
import ProposalStatusBadge from "@/components/ProposalStatusBadge";
import { REPLY_WINDOW_DAYS, replyDeadline } from "@/lib/antiGhosting";

// Shown to a logged-in freelancer on a project page: either the
// "Send proposal" form, or the proposal they already sent.
export default async function ApplyBox({
  supabase,
  project,
  freelancerId,
  justApplied,
}: {
  supabase: SupabaseClient;
  project: Project;
  freelancerId: string;
  justApplied: boolean;
}) {
  const [{ data: details }, myProposal] = await Promise.all([
    supabase.from("freelancer_details").select("id").eq("id", freelancerId).maybeSingle(),
    getMyProposalForProject(supabase, project.id, freelancerId),
  ]);

  // Already applied: show what they sent.
  if (myProposal) {
    return (
      <div>
        {justApplied && (
          <p className="mb-4 rounded-lg border border-green-500/40 bg-green-500/10 px-4 py-3 text-sm text-green-800 dark:text-green-300">
            ✅ Proposal sent! The client will review it and get back to you.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">Your proposal</p>
          <ProposalStatusBadge status={myProposal.status} viewer="freelancer" />
        </div>
        <p className="mt-2 text-sm">
          <span className="font-semibold">
            {formatBudget(project.budgetType, myProposal.bidAmount, myProposal.bidAmount)}
          </span>
          {myProposal.deliveryDays && <span className="text-muted"> · {myProposal.deliveryDays} days</span>}
          <span className="text-muted"> · Sent {formatDate(myProposal.createdAt)}</span>
        </p>
        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted">{myProposal.coverLetter}</p>
        {myProposal.status === "pending" && (
          <p className="mt-4 text-xs text-muted">
            No answer yet. If the client doesn&apos;t reply by {formatDate(replyDeadline(myProposal.createdAt).toISOString())},
            this proposal closes automatically, so you&apos;re never left waiting.
          </p>
        )}
        {myProposal.status === "expired" && (
          <p className="mt-4 rounded-lg border border-border bg-background px-4 py-3 text-sm">
            {project.closedForNoReply
              ? `The client didn't answer any proposal within ${REPLY_WINDOW_DAYS} days, so SkillBridge closed this project.`
              : project.status === "cancelled"
                ? "The client closed this project without choosing anyone."
                : "This proposal was closed without an answer from the client."}{" "}
            It&apos;s not a judgement of your work.{" "}
            <Link href="/dashboard" className="text-brand hover:underline">
              See projects matched to you
            </Link>
            .
          </p>
        )}
        {myProposal.status === "pending" && (
          <form action={withdrawProposal.bind(null, myProposal.id, project.id)} className="mt-4">
            <button type="submit" className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-background">
              Withdraw proposal
            </button>
          </form>
        )}
      </div>
    );
  }

  if (project.status !== "open") {
    return <p className="text-sm text-muted">This project is no longer accepting proposals.</p>;
  }

  // Must have a freelancer profile before applying.
  if (!details) {
    return (
      <>
        <p className="font-semibold">Complete your profile to apply</p>
        <p className="mt-1 text-sm text-muted">
          Clients look at your profile when they read your proposal.{" "}
          <Link href="/dashboard/profile" className="text-brand hover:underline">
            Set up your profile
          </Link>{" "}
          first, then come back here.
        </p>
      </>
    );
  }

  return (
    <>
      <p className="font-semibold">Send a proposal</p>
      <p className="mt-1 text-sm text-muted">Tell the client why you&apos;re the right person for this project.</p>
      <ProposalForm
        projectId={project.id}
        budgetType={project.budgetType}
        budgetHint={formatBudget(project.budgetType, project.budgetMin, project.budgetMax)}
      />
    </>
  );
}
