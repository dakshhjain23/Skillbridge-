// Shared code for reading and displaying projects.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, type Skill } from "@/lib/freelancers";

export type BudgetType = "fixed" | "hourly";
export type ExperienceLevel = "entry" | "intermediate" | "expert";
export type ProjectStatus = "open" | "in_progress" | "completed" | "cancelled";

export type Project = {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  description: string;
  category: { id: number; name: string } | null;
  budgetType: BudgetType;
  budgetMin: number;
  budgetMax: number;
  experienceLevel: ExperienceLevel;
  deadline: string | null; // "YYYY-MM-DD"
  status: ProjectStatus;
  // true when SkillBridge closed it because the client answered nobody
  // for 14 days (see lib/antiGhosting.ts)
  closedForNoReply: boolean;
  createdAt: string;
  skills: Skill[];
};

// Words shown to people instead of the database values.
export const experienceLabels: Record<ExperienceLevel, string> = {
  entry: "Entry level",
  intermediate: "Intermediate",
  expert: "Expert",
};

export const statusLabels: Record<ProjectStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Closed",
};

export const statusStyles: Record<ProjectStatus, string> = {
  open: "bg-green-500/15 text-green-700 dark:text-green-300",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  completed: "bg-surface text-muted",
  cancelled: "bg-surface text-muted",
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// e.g. "$500 – $1,000" (fixed) or "$20 – $40 /hr" (hourly)
export function formatBudget(type: BudgetType, min: number, max: number) {
  const range = min === max ? money.format(min) : `${money.format(min)} – ${money.format(max)}`;
  return type === "hourly" ? `${range} /hr` : range;
}

// e.g. "Nov 25, 2026". Uses UTC so a date never shifts by a day.
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

const PROJECT_COLUMNS = `id, client_id, title, description, budget_type, budget_min, budget_max,
  experience_level, deadline, status, closed_reason, created_at,
  client:profiles(full_name),
  category:categories(id, name),
  project_skills(skill:skills(id, name))`;

type ProjectRow = {
  id: string;
  client_id: string;
  title: string;
  description: string;
  budget_type: BudgetType;
  budget_min: string | number;
  budget_max: string | number;
  experience_level: ExperienceLevel;
  deadline: string | null;
  status: ProjectStatus;
  closed_reason: string | null;
  created_at: string;
  client: { full_name: string } | null;
  category: { id: number; name: string } | null;
  project_skills: { skill: Skill }[];
};

// Reshape Supabase's nested result into a simple Project.
function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    clientId: row.client_id,
    clientName: row.client?.full_name || "A client",
    title: row.title,
    description: row.description,
    category: row.category,
    budgetType: row.budget_type,
    budgetMin: Number(row.budget_min),
    budgetMax: Number(row.budget_max),
    experienceLevel: row.experience_level,
    deadline: row.deadline,
    status: row.status,
    closedForNoReply: row.closed_reason === "no_response",
    createdAt: row.created_at,
    skills: row.project_skills.map((ps) => ps.skill).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// One project, or null if it doesn't exist (or the visitor can't see it).
export async function getProject(supabase: SupabaseClient, id: string): Promise<Project | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from("projects").select(PROJECT_COLUMNS).eq("id", id).maybeSingle();
  if (error) console.error("[getProject]", error.message);
  return data ? toProject(data as unknown as ProjectRow) : null;
}

export type ProjectFilters = {
  q?: string; // words to search for in the title or description
  category?: string; // category slug, e.g. "web-development"
  type?: string; // "fixed" or "hourly"
  skill?: number; // a skill id
};

// Open projects for the "Browse projects" page, newest first.
export async function searchOpenProjects(supabase: SupabaseClient, filters: ProjectFilters): Promise<Project[]> {
  let query = supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(50);

  // Search words: remove characters that have a special meaning in the
  // database filter syntax, then look in the title and description.
  const words = filters.q?.replace(/[%_,().*\\:"']/g, " ").trim();
  if (words) query = query.or(`title.ilike.%${words}%,description.ilike.%${words}%`);

  if (filters.type === "fixed" || filters.type === "hourly") query = query.eq("budget_type", filters.type);

  if (filters.category) {
    const { data: category } = await supabase.from("categories").select("id").eq("slug", filters.category).maybeSingle();
    if (!category) return [];
    query = query.eq("category_id", category.id);
  }

  if (filters.skill) {
    // First find which projects need this skill, then keep only those.
    const { data: rows } = await supabase.from("project_skills").select("project_id").eq("skill_id", filters.skill);
    const ids = (rows ?? []).map((r) => r.project_id as string);
    if (ids.length === 0) return [];
    query = query.in("id", ids);
  }

  const { data, error } = await query;
  if (error) console.error("[searchOpenProjects]", error.message);
  return ((data ?? []) as unknown as ProjectRow[]).map(toProject);
}

// Several open projects at once (used by matching).
export async function getOpenProjectsByIds(supabase: SupabaseClient, ids: string[]): Promise<Project[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("projects").select(PROJECT_COLUMNS).eq("status", "open").in("id", ids);
  if (error) console.error("[getOpenProjectsByIds]", error.message);
  return ((data ?? []) as unknown as ProjectRow[]).map(toProject);
}

// All projects posted by one client, newest first.
export async function getClientProjects(supabase: SupabaseClient, clientId: string): Promise<Project[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  if (error) console.error("[getClientProjects]", error.message);
  return ((data ?? []) as unknown as ProjectRow[]).map(toProject);
}
