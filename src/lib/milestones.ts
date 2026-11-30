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

// "Done when" lists (supabase/migrations/0010_done_when.sql): each
// milestone's clear finish lines, agreed together with the plan.
export const MAX_CRITERIA = 8;

export type Criterion = { id: string; text: string };

// Reads naturally after "Done when": "A mockup is shared" -> "a mockup is
// shared". Leaves words like "API" or "iOS" alone.
export function afterDoneWhen(text: string) {
  return /^[A-Z][a-z\s]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}

// A client's "please change something", with its reasons.
export type ChangeRequest = {
  id: string;
  unmet: string[]; // texts of the done-when points that weren't met
  note: string;
  createdAt: string;
};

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
  criteria: Criterion[];
  changeHistory: ChangeRequest[]; // oldest first
};

type Row = {
  id: string;
  position: number;
  title: string;
  amount: string | number;
  due_date: string | null;
  status: MilestoneStatus;
  change_requests: number;
  delivered_at: string | null;
  approved_at: string | null;
  // These two are empty until database step 0010 has been run.
  milestone_criteria?: { id: string; position: number; text: string }[];
  milestone_change_requests?: { id: string; unmet_criteria: string[]; note: string; created_at: string }[];
};

const BASE_COLUMNS = "id, position, title, amount, due_date, status, change_requests, delivered_at, approved_at";

export async function getMilestones(supabase: SupabaseClient, contractId: string): Promise<Milestone[]> {
  const full = await supabase
    .from("contract_milestones")
    .select(
      `${BASE_COLUMNS}, milestone_criteria(id, position, text), milestone_change_requests(id, unmet_criteria, note, created_at)`,
    )
    .eq("contract_id", contractId)
    .order("position", { ascending: true });
  let rows = full.data as Row[] | null;
  if (full.error) {
    // Database step 0010 not run yet: load the milestones without done-when lists.
    console.error("[getMilestones]", full.error.message);
    const basic = await supabase
      .from("contract_milestones")
      .select(BASE_COLUMNS)
      .eq("contract_id", contractId)
      .order("position", { ascending: true });
    if (basic.error) console.error("[getMilestones]", basic.error.message);
    rows = basic.data as Row[] | null;
  }
  return (rows ?? []).map((m) => {
    const criteria = [...(m.milestone_criteria ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((k) => ({ id: k.id, text: k.text }));
    const textOf = new Map(criteria.map((k) => [k.id, k.text]));
    return {
      id: m.id,
      position: m.position,
      title: m.title,
      amount: Number(m.amount),
      dueDate: m.due_date,
      status: m.status,
      changeRequests: m.change_requests,
      deliveredAt: m.delivered_at,
      approvedAt: m.approved_at,
      criteria,
      changeHistory: [...(m.milestone_change_requests ?? [])]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((r) => ({
          id: r.id,
          unmet: r.unmet_criteria.map((id) => textOf.get(id) ?? "(removed point)"),
          note: r.note,
          createdAt: r.created_at,
        })),
    };
  });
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
