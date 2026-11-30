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
