"use server";

// Server code for proposals on a project page:
// sending one (freelancer), withdrawing it (freelancer),
// and accepting or rejecting one (the project's client).
// The database rules double-check who is allowed to do each.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/freelancers";

export type ProposalFormState = { error?: string };

export async function sendProposal(_prev: ProposalFormState, formData: FormData): Promise<ProposalFormState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your login has expired. Please log in again." };

  const projectId = String(formData.get("projectId") ?? "");
  const coverLetter = String(formData.get("coverLetter") ?? "").trim();
  const bidAmount = Number(formData.get("bidAmount"));
  const deliveryRaw = String(formData.get("deliveryDays") ?? "").trim();
  const deliveryDays = deliveryRaw ? Number(deliveryRaw) : null;

  if (!isUuid(projectId)) return { error: "Something went wrong. Please reload the page." };
  if (coverLetter.length < 50) return { error: "Please write at least 50 characters about why you're a good fit." };
  if (coverLetter.length > 3000) return { error: "Your message is too long (3,000 characters max)." };
  if (!(bidAmount >= 1 && bidAmount <= 1_000_000)) return { error: "Please enter your price (at least $1)." };
  if (deliveryDays !== null && !(Number.isInteger(deliveryDays) && deliveryDays >= 1 && deliveryDays <= 365)) {
    return { error: "Delivery time must be a whole number of days, from 1 to 365." };
  }

  const { error } = await supabase.from("proposals").insert({
    project_id: projectId,
    freelancer_id: userId,
    cover_letter: coverLetter,
    bid_amount: bidAmount,
    delivery_days: deliveryDays,
  });

  if (error) {
    console.error("[sendProposal]", error.code, error.message);
    // Turn database error codes into plain words.
    if (error.code === "23505") return { error: "You've already sent a proposal for this project." };
    if (error.code === "23503") return { error: "Please complete your freelancer profile before applying." };
    if (error.code === "42501") return { error: "This project isn't accepting proposals right now." };
    return { error: "Sorry, we couldn't send your proposal. Please try again." };
  }

  redirect(`/projects/${projectId}?applied=1`);
}

export async function withdrawProposal(proposalId: string, projectId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("proposals").update({ status: "withdrawn" }).eq("id", proposalId);
  if (error) console.error("[withdrawProposal]", error.message);
  revalidatePath(`/projects/${projectId}`);
}

export async function rejectProposal(proposalId: string, projectId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("proposals").update({ status: "rejected" }).eq("id", proposalId);
  if (error) console.error("[rejectProposal]", error.message);
  revalidatePath(`/projects/${projectId}`);
}

// Accepting hires the freelancer. The database does all of it at once:
// accepts this proposal, declines the other pending ones, and marks the
// project "in progress".
export async function acceptProposal(proposalId: string, projectId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_proposal", { p_proposal_id: proposalId });
  if (error) {
    console.error("[acceptProposal]", error.message);
    revalidatePath(`/projects/${projectId}`);
    return;
  }
  // Accepting creates a contract: take the client straight to it.
  const { data: contract } = await supabase.from("contracts").select("id").eq("project_id", projectId).maybeSingle();
  redirect(contract ? `/dashboard/contracts/${contract.id}` : `/projects/${projectId}`);
}
