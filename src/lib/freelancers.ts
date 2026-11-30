// Shared code for reading freelancer data from Supabase.
// Used by the "Edit my profile" page and the public profile page.

import type { SupabaseClient } from "@supabase/supabase-js";

export type Skill = { id: number; name: string };
export type CategoryWithSkills = { id: number; name: string; slug: string; skills: Skill[] };

export type FreelancerProfile = {
  id: string;
  fullName: string;
  headline: string;
  bio: string;
  hourlyRate: number | null;
  yearsExperience: number | null;
  portfolioUrl: string | null;
  isAvailable: boolean;
  category: { id: number; name: string; slug: string } | null;
  skills: (Skill & { level: string })[];
};

// All categories, each with its list of skills, in display order.
export async function getCategoriesWithSkills(supabase: SupabaseClient): Promise<CategoryWithSkills[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, skills(id, name)")
    .order("sort_order")
    .order("name", { referencedTable: "skills" });

  if (error) {
    console.error("[getCategoriesWithSkills]", error.message);
    return [];
  }
  return data as CategoryWithSkills[];
}

// Checks that a string looks like a user id, so a bad web address
// (e.g. /freelancers/hello) shows "not found" instead of an error.
export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

const FREELANCER_COLUMNS = `id, headline, bio, hourly_rate, years_experience, portfolio_url, is_available,
  profile:profiles!inner(full_name, role),
  category:categories(id, name, slug),
  freelancer_skills(level, skill:skills(id, name))`;

type FreelancerRow = {
  id: string;
  headline: string;
  bio: string;
  hourly_rate: string | number | null;
  years_experience: number | null;
  portfolio_url: string | null;
  is_available: boolean;
  profile: { full_name: string; role: string };
  category: { id: number; name: string; slug: string } | null;
  freelancer_skills: { level: string; skill: Skill }[];
};

// One freelancer's full profile, or null if they haven't created one yet.
export async function getFreelancerProfile(
  supabase: SupabaseClient,
  id: string,
): Promise<FreelancerProfile | null> {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase.from("freelancer_details").select(FREELANCER_COLUMNS).eq("id", id).maybeSingle();

  if (error) console.error("[getFreelancerProfile]", error.message);
  if (!data) return null;
  return toFreelancerProfile(data as unknown as FreelancerRow);
}

// Several freelancers' profiles at once (used by matching).
export async function getFreelancerProfilesByIds(
  supabase: SupabaseClient,
  ids: string[],
): Promise<FreelancerProfile[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("freelancer_details").select(FREELANCER_COLUMNS).in("id", ids);
  if (error) console.error("[getFreelancerProfilesByIds]", error.message);
  return ((data ?? []) as unknown as FreelancerRow[])
    .map(toFreelancerProfile)
    .filter((p): p is FreelancerProfile => p !== null);
}

// Supabase returns related rows as nested objects; reshape them into
// the simple FreelancerProfile shape the pages use.
function toFreelancerProfile(row: FreelancerRow): FreelancerProfile | null {
  if (row.profile.role !== "freelancer") return null;

  return {
    id: row.id,
    fullName: row.profile.full_name,
    headline: row.headline,
    bio: row.bio,
    hourlyRate: row.hourly_rate === null ? null : Number(row.hourly_rate),
    yearsExperience: row.years_experience,
    portfolioUrl: row.portfolio_url,
    isAvailable: row.is_available,
    category: row.category,
    skills: row.freelancer_skills
      .map((fs) => ({ ...fs.skill, level: fs.level }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}
