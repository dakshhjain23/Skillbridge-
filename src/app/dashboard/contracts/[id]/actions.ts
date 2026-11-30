"use server";

// Server code for one contract: moving it forward, sending messages and
// leaving a review. The database double-checks who may do each step.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/freelancers";

export type FormState = { error?: string; ok?: boolean };

// ---- Status changes (each one is a database function) ----
async function runStep(rpcName: string, contractId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpcName, { p_contract_id: contractId });
  if (error) console.error(`[${rpcName}]`, error.message);
  revalidatePath(`/dashboard/contracts/${contractId}`);
}

export async function markDelivered(contractId: string) {
  await runStep("contract_mark_delivered", contractId);
}
export async function requestChanges(contractId: string) {
  await runStep("contract_request_changes", contractId);
}
export async function completeContract(contractId: string) {
  await runStep("contract_complete", contractId);
}

// ---- Milestones (each step is a database function that checks the rules) ----

// The database explains what went wrong in plain words; pass that on.
function friendly(message: string) {
  return message.replace(/^.*?exception:\s*/i, "");
}

export async function addMilestone(contractId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const title = String(formData.get("title") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  if (title.length < 3 || title.length > 120) return { error: "Give the milestone a name of 3 to 120 characters." };
  if (!(amount >= 1 && amount <= 1_000_000)) return { error: "The amount must be at least $1." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { error: "Please pick a valid due date." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("milestone_add", {
    p_contract_id: contractId,
    p_title: title,
    p_amount: amount,
    p_due_date: dueDate || null,
  });
  if (error) {
    console.error("[milestone_add]", error.message);
    return { error: friendly(error.message) };
  }
  revalidatePath(`/dashboard/contracts/${contractId}`);
  return { ok: true };
}

// Buttons that only need an id. Errors are logged; the page shows the
// current state after reloading, and the buttons only appear when the step
// is allowed.
async function runMilestoneStep(rpcName: string, args: Record<string, string>, contractId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpcName, args);
  if (error) console.error(`[${rpcName}]`, error.message);
  revalidatePath(`/dashboard/contracts/${contractId}`);
}

export async function removeMilestone(milestoneId: string, contractId: string) {
  await runMilestoneStep("milestone_remove", { p_milestone_id: milestoneId }, contractId);
}
export async function acceptMilestonePlan(contractId: string) {
  await runMilestoneStep("milestone_accept_plan", { p_contract_id: contractId }, contractId);
}
export async function deliverMilestone(milestoneId: string, contractId: string) {
  await runMilestoneStep("milestone_deliver", { p_milestone_id: milestoneId }, contractId);
}
export async function removeCriterion(criterionId: string, contractId: string) {
  await runMilestoneStep("criterion_remove", { p_criterion_id: criterionId }, contractId);
}

// Client: add a "done when" point to a milestone while writing the plan.
export async function addCriterion(
  milestoneId: string,
  contractId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const text = String(formData.get("text") ?? "").trim();
  if (text.length < 5 || text.length > 300) return { error: "Write the point in 5 to 300 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("criterion_add", { p_milestone_id: milestoneId, p_text: text });
  if (error) {
    console.error("[criterion_add]", error.message);
    return { error: friendly(error.message) };
  }
  revalidatePath(`/dashboard/contracts/${contractId}`);
  return { ok: true };
}

// Client: send a delivered milestone back, saying which done-when points
// aren't met and/or what needs changing.
export async function requestMilestoneChanges(
  milestoneId: string,
  contractId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const unmet = formData.getAll("unmet").map(String).filter(isUuid);
  const note = String(formData.get("note") ?? "").trim();
  if (unmet.length === 0 && note.length < 5) {
    return { error: "Tick the points that aren't met, or explain what needs changing." };
  }
  if (note.length > 1000) return { error: "Keep the note under 1,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("milestone_request_changes", {
    p_milestone_id: milestoneId,
    p_unmet: unmet,
    p_note: note,
  });
  if (error) {
    console.error("[milestone_request_changes]", error.message);
    return { error: friendly(error.message) };
  }
  revalidatePath(`/dashboard/contracts/${contractId}`);
  return { ok: true };
}
export async function approveMilestone(milestoneId: string, contractId: string) {
  await runMilestoneStep("milestone_approve", { p_milestone_id: milestoneId }, contractId);
}

// ---- Messages ----
export async function sendMessage(contractId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { error: "Type a message first." };
  if (body.length > 2000) return { error: "Messages can be up to 2,000 characters." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Please log in again." };

  const { error } = await supabase.from("contract_messages").insert({ contract_id: contractId, sender_id: userId, body });
  if (error) {
    console.error("[sendMessage]", error.message);
    return { error: "Your message couldn't be sent. Please try again." };
  }
  revalidatePath(`/dashboard/contracts/${contractId}`);
  return { ok: true };
}

// ---- Reviews ----
export async function submitReview(
  contractId: string,
  revieweeId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Please choose 1 to 5 stars." };
  if (comment.length > 1000) return { error: "Your review can be up to 1,000 characters." };
  if (!isUuid(revieweeId)) return { error: "Something went wrong. Please reload the page." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Please log in again." };

  const { error } = await supabase
    .from("reviews")
    .insert({ contract_id: contractId, reviewer_id: userId, reviewee_id: revieweeId, rating, comment });
  if (error) {
    console.error("[submitReview]", error.code, error.message);
    if (error.code === "23505") return { error: "You've already reviewed this contract." };
    return { error: "Reviews can be left once the contract is completed." };
  }
  revalidatePath(`/dashboard/contracts/${contractId}`);
  return { ok: true };
}
