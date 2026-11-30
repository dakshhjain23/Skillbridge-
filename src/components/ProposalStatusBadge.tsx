import { proposalStatusLabels, proposalStatusStyles, type ProposalStatus } from "@/lib/proposals";

// `viewer` picks the wording: freelancers see "Waiting for reply",
// clients see "New", and so on.
export default function ProposalStatusBadge({
  status,
  viewer,
}: {
  status: ProposalStatus;
  viewer: "freelancer" | "client";
}) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${proposalStatusStyles[status]}`}>
      {proposalStatusLabels[viewer][status]}
    </span>
  );
}
