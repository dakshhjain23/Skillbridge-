// Public marketplace numbers for the /trust page. Totals and rates only;
// each rate is only revealed by the database once it's based on enough
// cases (see supabase/migrations/0011_public_stats.sql).

import type { SupabaseClient } from "@supabase/supabase-js";

type Rate = { sample: number; count: number | null };

export type PublicStats = {
  generated_at: string;
  min_sample: number;
  totals: { projects: number; completed_contracts: number; freelancers: number };
  fill_14d: Rate;
  client_reply_7d: Rate;
  completion: Rate;
  on_time: Rate;
  first_proposal_hours: { sample: number; median: number | null };
};

export async function getPublicStats(supabase: SupabaseClient): Promise<PublicStats | null> {
  const { data, error } = await supabase.rpc("public_marketplace_stats");
  if (error) {
    console.error("[getPublicStats]", error.message);
    return null;
  }
  return data as PublicStats;
}
