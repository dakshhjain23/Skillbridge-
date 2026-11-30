"use server";

// Server code for clients' projects: posting a new one, and closing or
// reopening an existing one.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type ProjectFormState = { error?: string };

const MAX_SKILLS = 10;

export async function createProject(_prev: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your login has expired. Please log in again." };

  // 1. Read and check the form.
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const categoryId = Number(formData.get("categoryId"));
  const budgetType = String(formData.get("budgetType"));
  const budgetMin = Number(formData.get("budgetMin"));
  const budgetMax = Number(formData.get("budgetMax"));
  const experienceLevel = String(formData.get("experienceLevel"));
  const deadline = String(formData.get("deadline") ?? "").trim();
  const skillIds = [...new Set(formData.getAll("skills").map(Number))].filter(Number.isInteger);

  if (title.length < 5 || title.length > 120) return { error: "The title needs 5 to 120 characters." };
  if (description.length < 30) return { error: "Please describe the project in at least 30 characters." };
  if (description.length > 5000) return { error: "The description is too long (5,000 characters max)." };
  if (!Number.isInteger(categoryId) || categoryId < 1) return { error: "Please choose a category." };
  if (budgetType !== "fixed" && budgetType !== "hourly") return { error: "Please choose a budget type." };
  if (!(budgetMin >= 1)) return { error: "The minimum budget must be at least $1." };
  if (!(budgetMax >= budgetMin)) return { error: "The maximum budget can't be lower than the minimum." };
  if (budgetMax > 1_000_000) return { error: "The maximum budget is too high." };
  if (!["entry", "intermediate", "expert"].includes(experienceLevel)) {
    return { error: "Please choose the experience level you need." };
  }
  if (deadline) {
    const today = new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < today) {
      return { error: "The deadline must be today or a later date." };
    }
  }
  if (skillIds.length === 0) return { error: "Please pick at least one skill the project needs." };
  if (skillIds.length > MAX_SKILLS) return { error: `Please pick at most ${MAX_SKILLS} skills.` };

  // 2. Save the project. The database checks this person is a client.
  const { data: project, error } = await supabase
    .from("projects")
    .insert({
      client_id: userId,
      title,
      description,
      category_id: categoryId,
      budget_type: budgetType,
      budget_min: budgetMin,
      budget_max: budgetMax,
      experience_level: experienceLevel,
      deadline: deadline || null,
    })
    .select("id")
    .single();

  if (error || !project) {
    console.error("[createProject] insert:", error?.message);
    return { error: "Sorry, we couldn't post your project. Please try again." };
  }

  // 3. Save the skills it needs.
  const { error: skillsError } = await supabase
    .from("project_skills")
    .insert(skillIds.map((skillId) => ({ project_id: project.id, skill_id: skillId })));

  if (skillsError) {
    console.error("[createProject] skills:", skillsError.message);
    // Don't leave a half-saved project visible: close it.
    await supabase.from("projects").update({ status: "cancelled" }).eq("id", project.id);
    return { error: "Sorry, we couldn't save the project's skills. Please try again." };
  }

  redirect(`/projects/${project.id}?posted=1`);
}

// Close an open project (hides it from everyone else) or reopen it.
export async function setProjectOpen(projectId: string, open: boolean) {
  const supabase = await createClient();
  // The database rules only allow this for the project's owner.
  const { error } = await supabase
    .from("projects")
    .update({ status: open ? "open" : "cancelled" })
    .eq("id", projectId);
  if (error) console.error("[setProjectOpen]", error.message);
  revalidatePath("/dashboard/projects");
}
