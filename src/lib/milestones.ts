// Milestones: a fixed-price contract split into parts that are delivered
// and approved one at a time. The rules live in the database
// (supabase/migrations/0009_milestones.sql):
//   1. the client writes the plan (2–10 parts adding up to the price)
//   2. the freelancer accepts it, and it's locked
//   3. parts are delivered and approved in order
//   4. approving the last part completes the contract

import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_MILESTONES = 10;
export const MIN_MILESTONES = 2;

export type MilestoneStatus = "pending" | "delivered" | "approved";

export type Milestone = {
  id: string;
  position: number;
  title: string;
  amount: number;
  dueDate: string | null; // "YYYY-MM-DD"
  status: MilestoneStatus;
  changeRequests: number;
  deliveredAt: string | null;
  approvedAt: string | null;
};

export async function getMilestones(supabase: SupabaseClient, contractId: string): Promise<Milestone[]> {
  const { data, error } = await supabase
    .from("contract_milestones")
    .select("id, position, title, amount, due_date, status, change_requests, delivered_at, approved_at")
    .eq("contract_id", contractId)
    .order("position", { ascending: true });
  if (error) console.error("[getMilestones]", error.message);
  return (data ?? []).map((m) => ({
    id: m.id,
    position: m.position,
    title: m.title,
    amount: Number(m.amount),
    dueDate: m.due_date,
    status: m.status,
    changeRequests: m.change_requests,
    deliveredAt: m.delivered_at,
    approvedAt: m.approved_at,
  }));
}

// The part being worked on now: the first one not yet approved.
export function currentMilestone(milestones: Milestone[]) {
  return milestones.find((m) => m.status !== "approved") ?? null;
}

// Totals for the progress line, e.g. "2 of 4 approved · $900 of $1,800".
export function milestoneProgress(milestones: Milestone[]) {
  const approved = milestones.filter((m) => m.status === "approved");
  return {
    approvedCount: approved.length,
    approvedAmount: approved.reduce((sum, m) => sum + m.amount, 0),
    total: milestones.reduce((sum, m) => sum + m.amount, 0),
  };
}

export const milestoneStatusLabels: Record<MilestoneStatus, string> = {
  pending: "In progress",
  delivered: "Delivered – waiting for approval",
  approved: "Approved",
};

export const milestoneStatusStyles: Record<MilestoneStatus, string> = {
  pending: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  delivered: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-green-500/15 text-green-700 dark:text-green-300",
};
