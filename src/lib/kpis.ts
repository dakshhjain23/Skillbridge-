// Marketplace KPIs for the admin Insights page.
// The numbers come from admin-only database functions (they refuse to run
// for anyone who isn't in the private "admins" list).

import type { SupabaseClient } from "@supabase/supabase-js";
import { rankMatches, scoreMatch, type MatchProject } from "@/lib/matching/score";
import { getTrackRecords } from "@/lib/trackRecord";

type Ratio = { eligible: number; count?: number; filled?: number; responded?: number };

export type Kpis = {
  generated_at: string;
  totals: { projects: number; proposals: number; contracts: number; clients: number; freelancers: number };
  fill_14d: { eligible: number; filled: number };
  fill_14d_by_category: { category: string; eligible: number; filled: number }[];
  zero_proposals_72h: Ratio & { count: number };
  three_plus_proposals_48h: Ratio & { count: number };
  median_hours_to_first_proposal: number | null;
  median_hours_to_hire: number | null;
  client_response_7d: { eligible: number; responded: number };
  completed_contracts_by_week: { week_start: string; count: number; value: number }[];
  supply_30d: { active_freelancers: number; with_active_contract: number };
  repeat_clients_90d: { clients_who_hired: number; hired_again_within_90d: number };
  contract_quality: {
    finished: number;
    completed: number;
    cancelled: number;
    completed_with_deadline: number;
    on_time: number;
    with_change_requests: number;
  };
};

export async function isAdmin(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) console.error("[isAdmin]", error.message);
  return data === true;
}

export async function getKpis(supabase: SupabaseClient): Promise<Kpis | null> {
  const { data, error } = await supabase.rpc("admin_marketplace_kpis");
  if (error) {
    console.error("[getKpis]", error.message);
    return null;
  }
  return data as Kpis;
}

// ---- Match-score health: do higher scores lead to more hires? ----

export type ScoreBand = { label: string; min: number; max: number; proposals: number; hired: number };

export type MatchHealth = {
  bands: ScoreBand[];
  hires: number;
  hiresFromTop5: number; // hires where the freelancer was in the project's top 5
  avgScoreHired: number | null;
  avgScoreNotHired: number | null;
};

type MatchingData = {
  projects: {
    id: string;
    category_id: number | null;
    budget_type: "fixed" | "hourly";
    budget_min: number;
    budget_max: number;
    experience_level: "entry" | "intermediate" | "expert";
    skill_ids: number[];
  }[];
  freelancers: {
    id: string;
    category_id: number | null;
    hourly_rate: number | null;
    years_experience: number | null;
    is_available: boolean;
    skill_ids: number[];
  }[];
  proposals: { project_id: string; freelancer_id: string; status: string }[];
};

const BANDS = [
  { label: "0–39", min: 0, max: 39 },
  { label: "40–59", min: 40, max: 59 },
  { label: "60–79", min: 60, max: 79 },
  { label: "80–100", min: 80, max: 100 },
];

// Scores are recalculated with today's profiles and track records, so they
// can differ a little from the score shown when the proposal was sent.
export async function getMatchHealth(supabase: SupabaseClient): Promise<MatchHealth | null> {
  const { data, error } = await supabase.rpc("admin_matching_data");
  if (error) {
    console.error("[getMatchHealth]", error.message);
    return null;
  }
  const d = data as MatchingData;
  const tracks = await getTrackRecords(
    supabase,
    d.freelancers.map((f) => f.id),
  );

  const projects = new Map(
    d.projects.map((p) => [
      p.id,
      {
        skillIds: p.skill_ids,
        categoryId: p.category_id,
        budgetType: p.budget_type,
        budgetMin: Number(p.budget_min),
        budgetMax: Number(p.budget_max),
        experienceLevel: p.experience_level,
      } satisfies MatchProject,
    ]),
  );
  const freelancers = new Map(
    d.freelancers.map((f) => [
      f.id,
      {
        skillIds: f.skill_ids,
        categoryId: f.category_id,
        hourlyRate: f.hourly_rate === null ? null : Number(f.hourly_rate),
        yearsExperience: f.years_experience,
        isAvailable: f.is_available,
        track: tracks.get(f.id) ?? null,
      },
    ]),
  );

  const bands: ScoreBand[] = BANDS.map((b) => ({ ...b, proposals: 0, hired: 0 }));
  const hiredScores: number[] = [];
  const otherScores: number[] = [];
  let hiresFromTop5 = 0;

  for (const proposal of d.proposals) {
    if (proposal.status === "withdrawn") continue;
    const project = projects.get(proposal.project_id);
    const freelancer = freelancers.get(proposal.freelancer_id);
    if (!project || !freelancer) continue;

    const score = scoreMatch(project, freelancer).score;
    const band = bands.find((b) => score >= b.min && score <= b.max)!;
    band.proposals++;
    const hired = proposal.status === "accepted";
    if (hired) {
      band.hired++;
      hiredScores.push(score);
      // Was this freelancer in the project's top 5 among all freelancers?
      const ranked = rankMatches(
        [...freelancers.entries()].map(([id, f]) => ({ id, match: scoreMatch(project, f) })),
      );
      if (ranked.slice(0, 5).some((r) => r.id === proposal.freelancer_id)) hiresFromTop5++;
    } else {
      otherScores.push(score);
    }
  }

  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return {
    bands,
    hires: hiredScores.length,
    hiresFromTop5,
    avgScoreHired: avg(hiredScores),
    avgScoreNotHired: avg(otherScores),
  };
}
