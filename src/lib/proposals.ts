// Shared code for proposals (freelancers applying to projects).
// The database only returns proposals the visitor is allowed to see:
// their own (freelancer) or those on their own projects (client).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BudgetType, ProjectStatus } from "@/lib/projects";

// "expired": nobody answered within 14 days, or the client closed the
// project while it was still waiting (see lib/antiGhosting.ts).
export type ProposalStatus = "pending" | "accepted" | "rejected" | "withdrawn" | "expired";

export type Proposal = {
  id: string;
  projectId: string;
  freelancerId: string;
  freelancerName: string;
  freelancerHeadline: string;
  coverLetter: string;
  bidAmount: number;
  deliveryDays: number | null;
  status: ProposalStatus;
  createdAt: string;
};

export type MyProposal = Proposal & {
  project: {
    id: string;
    title: string;
    status: ProjectStatus;
    budgetType: BudgetType;
    closedForNoReply: boolean;
  } | null;
};

// The same status reads differently for the freelancer who sent the
// proposal and for the client who received it.
export const proposalStatusLabels: Record<"freelancer" | "client", Record<ProposalStatus, string>> = {
  freelancer: {
    pending: "Waiting for reply",
    accepted: "Accepted – you're hired!",
    rejected: "Not selected",
    withdrawn: "Withdrawn",
    expired: "Closed – no reply",
  },
  client: {
    pending: "New",
    accepted: "Hired",
    rejected: "Declined",
    withdrawn: "Withdrawn",
    expired: "Closed – not answered",
  },
};

export const proposalStatusStyles: Record<ProposalStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  accepted: "bg-green-500/15 text-green-700 dark:text-green-300",
  rejected: "bg-surface text-muted",
  withdrawn: "bg-surface text-muted",
  expired: "bg-surface text-muted",
};

const COLUMNS = `id, project_id, freelancer_id, cover_letter, bid_amount, delivery_days, status, created_at,
  freelancer:freelancer_details(headline, profile:profiles(full_name))`;

type Row = {
  id: string;
  project_id: string;
  freelancer_id: string;
  cover_letter: string;
  bid_amount: string | number;
  delivery_days: number | null;
  status: ProposalStatus;
  created_at: string;
  freelancer: { headline: string; profile: { full_name: string } | null } | null;
  project?: {
    id: string;
    title: string;
    status: ProjectStatus;
    budget_type: BudgetType;
    closed_reason: string | null;
  } | null;
};

function toProposal(row: Row): Proposal {
  return {
    id: row.id,
    projectId: row.project_id,
    freelancerId: row.freelancer_id,
    freelancerName: row.freelancer?.profile?.full_name || "Freelancer",
    freelancerHeadline: row.freelancer?.headline ?? "",
    coverLetter: row.cover_letter,
    bidAmount: Number(row.bid_amount),
    deliveryDays: row.delivery_days,
    status: row.status,
    createdAt: row.created_at,
  };
}

// For a client: every proposal on one of their projects (pending first).
export async function getProjectProposals(supabase: SupabaseClient, projectId: string): Promise<Proposal[]> {
  const { data, error } = await supabase
    .from("proposals")
    .select(COLUMNS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) console.error("[getProjectProposals]", error.message);
  const order: Record<ProposalStatus, number> = { accepted: 0, pending: 1, rejected: 2, expired: 3, withdrawn: 4 };
  return ((data ?? []) as unknown as Row[]).map(toProposal).sort((a, b) => order[a.status] - order[b.status]);
}

// For a freelancer: their proposal on one project, if they sent one.
export async function getMyProposalForProject(
  supabase: SupabaseClient,
  projectId: string,
  freelancerId: string,
): Promise<Proposal | null> {
  const { data, error } = await supabase
    .from("proposals")
    .select(COLUMNS)
    .eq("project_id", projectId)
    .eq("freelancer_id", freelancerId)
    .maybeSingle();
  if (error) console.error("[getMyProposalForProject]", error.message);
  return data ? toProposal(data as unknown as Row) : null;
}

// For a freelancer: all the proposals they've sent, newest first.
export async function getFreelancerProposals(supabase: SupabaseClient, freelancerId: string): Promise<MyProposal[]> {
  const { data, error } = await supabase
    .from("proposals")
    .select(`${COLUMNS}, project:projects(id, title, status, budget_type, closed_reason)`)
    .eq("freelancer_id", freelancerId)
    .order("created_at", { ascending: false });
  if (error) console.error("[getFreelancerProposals]", error.message);
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    ...toProposal(row),
    project: row.project
      ? {
          id: row.project.id,
          title: row.project.title,
          status: row.project.status,
          budgetType: row.project.budget_type,
          closedForNoReply: row.project.closed_reason === "no_response",
        }
      : null,
  }));
}
