// Freelancers' public track records: what they've actually delivered on
// SkillBridge. Counts only; comes from the database function
// freelancer_track_records (see supabase/migrations/0007_...).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { TrackRecord } from "@/lib/matching/score";

export type { TrackRecord } from "@/lib/matching/score";

type Row = {
  freelancer_id: string;
  finished_count: number;
  completed_count: number;
  on_time_count: number;
  with_deadline_count: number;
  repeat_clients: number;
  review_count: number;
  avg_rating: string | number | null;
  proven_skill_ids: number[] | null;
};

export async function getTrackRecords(supabase: SupabaseClient, ids: string[]): Promise<Map<string, TrackRecord>> {
  const records = new Map<string, TrackRecord>();
  if (ids.length === 0) return records;

  const { data, error } = await supabase.rpc("freelancer_track_records", { p_ids: ids });
  if (error) {
    // If the database step hasn't been run yet, matching still works:
    // everyone is simply treated as new.
    console.error("[getTrackRecords]", error.message);
    return records;
  }

  for (const r of (data ?? []) as Row[]) {
    records.set(r.freelancer_id, {
      finishedCount: r.finished_count,
      completedCount: r.completed_count,
      onTimeCount: r.on_time_count,
      withDeadlineCount: r.with_deadline_count,
      repeatClients: r.repeat_clients,
      reviewCount: r.review_count,
      avgRating: r.avg_rating === null ? null : Number(r.avg_rating),
      provenSkillIds: r.proven_skill_ids ?? [],
    });
  }
  return records;
}
