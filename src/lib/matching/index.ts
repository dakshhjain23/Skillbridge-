// Finds and ranks matches using the scoring rules in ./score.ts.
//   getMatchesForProject     best freelancers for a client's project
//   getMatchesForFreelancer  best open projects for a freelancer
// Both include each freelancer's track record (what they've delivered here).

import type { SupabaseClient } from "@supabase/supabase-js";
import { getFreelancerProfilesByIds, type FreelancerProfile } from "@/lib/freelancers";
import { getOpenProjectsByIds, type Project } from "@/lib/projects";
import { getTrackRecords } from "@/lib/trackRecord";
import {
  rankMatches,
  scoreMatch,
  type MatchFreelancer,
  type MatchProject,
  type MatchResult,
  type TrackRecord,
} from "./score";

export type { MatchResult } from "./score";

// Only show matches that are at least this good.
const MIN_SCORE = 30;

export function toMatchProject(p: Project): MatchProject {
  return {
    skillIds: p.skills.map((s) => s.id),
    categoryId: p.category?.id ?? null,
    budgetType: p.budgetType,
    budgetMin: p.budgetMin,
    budgetMax: p.budgetMax,
    experienceLevel: p.experienceLevel,
  };
}

export function toMatchFreelancer(f: FreelancerProfile, track?: TrackRecord | null): MatchFreelancer {
  return {
    skillIds: f.skills.map((s) => s.id),
    categoryId: f.category?.id ?? null,
    hourlyRate: f.hourlyRate,
    yearsExperience: f.yearsExperience,
    isAvailable: f.isAvailable,
    track: track ?? null,
  };
}

export type FreelancerMatch = { freelancer: FreelancerProfile; match: MatchResult };
export type ProjectMatch = { project: Project; match: MatchResult };

export async function getMatchesForProject(
  supabase: SupabaseClient,
  project: Project,
  limit = 5,
): Promise<FreelancerMatch[]> {
  const skillIds = project.skills.map((s) => s.id);
  if (skillIds.length === 0) return [];

  // Candidates: freelancers who have at least one of the project's skills.
  const { data: rows } = await supabase.from("freelancer_skills").select("freelancer_id").in("skill_id", skillIds);
  const candidateIds = [...new Set((rows ?? []).map((r) => r.freelancer_id as string))].filter(
    (id) => id !== project.clientId,
  );
  const [freelancers, tracks] = await Promise.all([
    getFreelancerProfilesByIds(supabase, candidateIds),
    getTrackRecords(supabase, candidateIds),
  ]);

  const target = toMatchProject(project);
  const scored = freelancers.map((freelancer) => ({
    freelancer,
    match: scoreMatch(target, toMatchFreelancer(freelancer, tracks.get(freelancer.id))),
  }));
  return rankMatches(scored)
    .filter((m) => m.match.score >= MIN_SCORE)
    .slice(0, limit);
}

export async function getMatchesForFreelancer(
  supabase: SupabaseClient,
  freelancer: FreelancerProfile,
  limit = 5,
): Promise<ProjectMatch[]> {
  const skillIds = freelancer.skills.map((s) => s.id);
  if (skillIds.length === 0) return [];

  // Candidates: open projects needing at least one of the freelancer's skills,
  // minus projects they've already sent a proposal to.
  const [{ data: rows }, { data: applied }, tracks] = await Promise.all([
    supabase.from("project_skills").select("project_id").in("skill_id", skillIds),
    supabase.from("proposals").select("project_id").eq("freelancer_id", freelancer.id),
    getTrackRecords(supabase, [freelancer.id]),
  ]);
  const appliedIds = new Set((applied ?? []).map((r) => r.project_id as string));
  const candidateIds = [...new Set((rows ?? []).map((r) => r.project_id as string))].filter((id) => !appliedIds.has(id));
  const projects = await getOpenProjectsByIds(supabase, candidateIds);

  const me = toMatchFreelancer(freelancer, tracks.get(freelancer.id));
  const scored = projects.map((project) => ({ project, match: scoreMatch(toMatchProject(project), me) }));
  return rankMatches(scored)
    .filter((m) => m.match.score >= MIN_SCORE)
    .slice(0, limit);
}
