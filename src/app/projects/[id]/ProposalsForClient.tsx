import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getProjectProposals } from "@/lib/proposals";
import { formatBudget, formatDate, type Project } from "@/lib/projects";
import { acceptProposal, rejectProposal } from "./actions";
import ProposalStatusBadge from "@/components/ProposalStatusBadge";
import { daysLeftToReply, REPLY_WINDOW_DAYS, replyDeadline } from "@/lib/antiGhosting";

// Shown only to the client who owns the project: every proposal received,
// with Accept / Decline buttons while the project is still open.
export default async function ProposalsForClient({
  supabase,
  project,
}: {
  supabase: SupabaseClient;
  project: Project;
}) {
  const proposals = await getProjectProposals(supabase, project.id);
  const visible = proposals.filter((p) => p.status !== "withdrawn");
  const canDecide = project.status === "open";

  return (
    <section className="mt-12">
      <h2 className="text-lg font-semibold">
        Proposals <span className="text-muted">({visible.length})</span>
      </h2>
      {visible.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted">
          No proposals yet. Freelancers who apply will appear here.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {visible.map((proposal) => (
            <li key={proposal.id} className="rounded-xl border border-border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link href={`/freelancers/${proposal.freelancerId}`} className="font-semibold hover:text-brand">
                    {proposal.freelancerName}
                  </Link>
                  <p className="text-sm text-muted">{proposal.freelancerHeadline}</p>
                </div>
                <ProposalStatusBadge status={proposal.status} viewer="client" />
              </div>
              <p className="mt-3 text-sm">
                <span className="font-semibold">
                  {formatBudget(project.budgetType, proposal.bidAmount, proposal.bidAmount)}
                </span>
                {proposal.deliveryDays && <span className="text-muted"> · {proposal.deliveryDays} days</span>}
                <span className="text-muted"> · Sent {formatDate(proposal.createdAt)}</span>
              </p>
              {canDecide && proposal.status === "pending" && (
                <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  Please answer by {formatDate(replyDeadline(proposal.createdAt).toISOString())} (
                  {daysLeftToReply(proposal.createdAt)} days left)
                </p>
              )}
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted">{proposal.coverLetter}</p>

              {canDecide && proposal.status === "pending" && (
                <div className="mt-4 flex gap-2">
                  <form action={acceptProposal.bind(null, proposal.id, project.id)}>
                    <button
                      type="submit"
                      className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background"
                    >
                      Accept &amp; hire
                    </button>
                  </form>
                  <form action={rejectProposal.bind(null, proposal.id, project.id)}>
                    <button type="submit" className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface">
                      Decline
                    </button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canDecide && visible.some((p) => p.status === "pending") && (
        <p className="mt-3 text-xs text-muted">
          Accepting a proposal hires that freelancer, marks the project &ldquo;In progress&rdquo; and declines the
          other pending proposals. Proposals not answered within {REPLY_WINDOW_DAYS} days close automatically, and if
          you answer none of them, the project closes too. A quick &ldquo;Decline&rdquo; is kinder than silence, and
          your reply rate is shown to freelancers.
        </p>
      )}
    </section>
  );
}
