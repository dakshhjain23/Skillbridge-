// Shared code for contracts, their messages and reviews.
// The database only returns contracts and messages to the two people
// involved; reviews are public.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "@/lib/freelancers";
import type { BudgetType, ProjectStatus } from "@/lib/projects";

export type ContractStatus = "active" | "delivered" | "completed" | "cancelled";

export type Contract = {
  id: string;
  status: ContractStatus;
  amount: number;
  budgetType: BudgetType;
  clientId: string;
  clientName: string;
  freelancerId: string;
  freelancerName: string;
  project: { id: string; title: string; status: ProjectStatus } | null;
  deliveredAt: string | null;
  completedAt: string | null;
  // When the freelancer accepted the milestone plan (null = no agreed plan).
  milestonesAgreedAt: string | null;
  createdAt: string;
};

export type Message = { id: string; senderId: string; senderName: string; body: string; createdAt: string };

export type Review = {
  id: string;
  contractId: string;
  reviewerId: string;
  reviewerName: string;
  revieweeId: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export const contractStatusLabels: Record<ContractStatus, string> = {
  active: "In progress",
  delivered: "Delivered – waiting for approval",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const contractStatusStyles: Record<ContractStatus, string> = {
  active: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  delivered: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  completed: "bg-green-500/15 text-green-700 dark:text-green-300",
  cancelled: "bg-surface text-muted",
};

const CONTRACT_COLUMNS = `id, status, amount, budget_type, client_id, freelancer_id, delivered_at, completed_at,
  milestones_agreed_at, created_at,
  client:profiles(full_name),
  freelancer:freelancer_details(profile:profiles(full_name)),
  project:projects(id, title, status)`;

type ContractRow = {
  id: string;
  status: ContractStatus;
  amount: string | number;
  budget_type: BudgetType;
  client_id: string;
  freelancer_id: string;
  delivered_at: string | null;
  completed_at: string | null;
  milestones_agreed_at: string | null;
  created_at: string;
  client: { full_name: string } | null;
  freelancer: { profile: { full_name: string } | null } | null;
  project: { id: string; title: string; status: ProjectStatus } | null;
};

function toContract(row: ContractRow): Contract {
  return {
    id: row.id,
    status: row.status,
    amount: Number(row.amount),
    budgetType: row.budget_type,
    clientId: row.client_id,
    clientName: row.client?.full_name || "Client",
    freelancerId: row.freelancer_id,
    freelancerName: row.freelancer?.profile?.full_name || "Freelancer",
    project: row.project,
    deliveredAt: row.delivered_at,
    completedAt: row.completed_at,
    milestonesAgreedAt: row.milestones_agreed_at,
    createdAt: row.created_at,
  };
}

// Every contract the logged-in person is part of, newest first.
export async function getMyContracts(supabase: SupabaseClient): Promise<Contract[]> {
  const { data, error } = await supabase
    .from("contracts")
    .select(CONTRACT_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) console.error("[getMyContracts]", error.message);
  return ((data ?? []) as unknown as ContractRow[]).map(toContract);
}

export async function getContract(supabase: SupabaseClient, id: string): Promise<Contract | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from("contracts").select(CONTRACT_COLUMNS).eq("id", id).maybeSingle();
  if (error) console.error("[getContract]", error.message);
  return data ? toContract(data as unknown as ContractRow) : null;
}

// The contract for a project, if the visitor is allowed to see it.
export async function getContractIdForProject(supabase: SupabaseClient, projectId: string): Promise<string | null> {
  const { data } = await supabase.from("contracts").select("id").eq("project_id", projectId).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

export async function getMessages(supabase: SupabaseClient, contractId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from("contract_messages")
    .select("id, sender_id, body, created_at, sender:profiles(full_name)")
    .eq("contract_id", contractId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) console.error("[getMessages]", error.message);
  return ((data ?? []) as unknown as {
    id: string;
    sender_id: string;
    body: string;
    created_at: string;
    sender: { full_name: string } | null;
  }[]).map((m) => ({
    id: m.id,
    senderId: m.sender_id,
    senderName: m.sender?.full_name || "Someone",
    body: m.body,
    createdAt: m.created_at,
  }));
}

const REVIEW_COLUMNS = `id, contract_id, reviewer_id, reviewee_id, rating, comment, created_at,
  reviewer:profiles!reviews_reviewer_id_fkey(full_name)`;

type ReviewRow = {
  id: string;
  contract_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string;
  created_at: string;
  reviewer: { full_name: string } | null;
};

function toReview(row: ReviewRow): Review {
  return {
    id: row.id,
    contractId: row.contract_id,
    reviewerId: row.reviewer_id,
    reviewerName: row.reviewer?.full_name || "Someone",
    revieweeId: row.reviewee_id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
  };
}

export async function getContractReviews(supabase: SupabaseClient, contractId: string): Promise<Review[]> {
  const { data, error } = await supabase.from("reviews").select(REVIEW_COLUMNS).eq("contract_id", contractId);
  if (error) console.error("[getContractReviews]", error.message);
  return ((data ?? []) as unknown as ReviewRow[]).map(toReview);
}

// Reviews someone has received, newest first, plus their average rating.
export async function getReviewsFor(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ reviews: Review[]; average: number | null }> {
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEW_COLUMNS)
    .eq("reviewee_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) console.error("[getReviewsFor]", error.message);
  const reviews = ((data ?? []) as unknown as ReviewRow[]).map(toReview);
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : null;
  return { reviews, average };
}
