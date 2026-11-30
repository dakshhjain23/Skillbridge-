// Anti-ghosting: nobody waits forever for an answer.
// The rules themselves live in the database (supabase/migrations/0008_...):
//   - a proposal nobody answers for 14 days is closed ("expired")
//   - a project whose client hasn't answered anyone for 14 days closes
//   - each client's reply rate (within 7 days) is public

import type { SupabaseClient } from "@supabase/supabase-js";

export const REPLY_WINDOW_DAYS = 14; // must match the database rule
const DAY_MS = 24 * 60 * 60 * 1000;

// Apply the 14-day rule before showing proposals or projects, so pages
// never show a proposal as "waiting" past its deadline.
export async function closeUnansweredProposals(supabase: SupabaseClient) {
  const { error } = await supabase.rpc("close_unanswered_proposals");
  // Not fatal: if the database step hasn't been run yet, pages still work.
  if (error) console.error("[closeUnansweredProposals]", error.message);
}

// The date by which a proposal must be answered.
export function replyDeadline(createdAt: string) {
  return new Date(new Date(createdAt).getTime() + REPLY_WINDOW_DAYS * DAY_MS);
}

// Whole days a proposal has waited, and whole days left to answer it.
export function waitingDays(createdAt: string, now = Date.now()) {
  return Math.floor((now - new Date(createdAt).getTime()) / DAY_MS);
}
// "less than a day", "1 day", "5 days"
export function formatWaiting(createdAt: string, now = Date.now()) {
  const days = waitingDays(createdAt, now);
  return days < 1 ? "less than a day" : days === 1 ? "1 day" : `${days} days`;
}
export function daysLeftToReply(createdAt: string, now = Date.now()) {
  return Math.max(0, Math.ceil((replyDeadline(createdAt).getTime() - now) / DAY_MS));
}

export type ReplyRate = { counted: number; answered: number };

// Reply rates for several clients at once.
export async function getClientReplyRates(supabase: SupabaseClient, clientIds: string[]): Promise<Map<string, ReplyRate>> {
  const rates = new Map<string, ReplyRate>();
  const ids = [...new Set(clientIds)];
  if (ids.length === 0) return rates;
  const { data, error } = await supabase.rpc("client_reply_rates", { p_client_ids: ids });
  if (error) {
    console.error("[getClientReplyRates]", error.message);
    return rates;
  }
  for (const r of (data ?? []) as { client_id: string; proposals_counted: number; answered_in_7d: number }[]) {
    rates.set(r.client_id, { counted: r.proposals_counted, answered: r.answered_in_7d });
  }
  return rates;
}

// e.g. "Replies to 90% of proposals within 7 days (9 of 10)".
// With fewer than 3 proposals a percentage would mislead, so say so.
export function describeReplyRate(rate: ReplyRate | undefined): { text: string; tone: "good" | "ok" | "poor" | "new" } {
  if (!rate || rate.counted === 0) return { text: "New client: no reply history yet", tone: "new" };
  const percent = Math.round((rate.answered / rate.counted) * 100);
  const counts = `${rate.answered} of ${rate.counted}`;
  if (rate.counted < 3) {
    return { text: `Replied to ${counts} ${rate.counted === 1 ? "proposal" : "proposals"} within 7 days`, tone: "new" };
  }
  return {
    text: `Replies to ${percent}% of proposals within 7 days (${counts})`,
    tone: percent >= 80 ? "good" : percent >= 50 ? "ok" : "poor",
  };
}
