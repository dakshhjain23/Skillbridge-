"use server";

// "Explain with AI" on a match card: asks Claude why this freelancer fits
// this project, then saves the answer so we only ask once per match.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProject } from "@/lib/projects";
import { getFreelancerProfile } from "@/lib/freelancers";
import { explainMatch } from "@/lib/ai/explainMatch";
import { scoreMatch } from "@/lib/matching/score";

export type ExplainState = { error?: string };

// (The button passes projectId and freelancerId; React's previous-state
// argument isn't needed, so it's left out.)
export async function explainMatchAction(projectId: string, freelancerId: string): Promise<ExplainState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Please log in again." };

  const [project, freelancer] = await Promise.all([
    getProject(supabase, projectId),
    getFreelancerProfile(supabase, freelancerId),
  ]);
  // Only the project's owner may ask (the database checks this again on save).
  if (!project || project.clientId !== userId) return { error: "Only the project's owner can do this." };
  if (!freelancer) return { error: "This freelancer's profile isn't available any more." };

  // Recalculate the score now, so the explanation matches what's on screen.
  const match = scoreMatch(
    {
      skillIds: project.skills.map((s) => s.id),
      categoryId: project.category?.id ?? null,
      budgetType: project.budgetType,
      budgetMin: project.budgetMin,
      budgetMax: project.budgetMax,
      experienceLevel: project.experienceLevel,
    },
    {
      skillIds: freelancer.skills.map((s) => s.id),
      categoryId: freelancer.category?.id ?? null,
      hourlyRate: freelancer.hourlyRate,
      yearsExperience: freelancer.yearsExperience,
      isAvailable: freelancer.isAvailable,
    },
  );

  const result = await explainMatch(project, freelancer, match);
  if (!result.ok) {
    return {
      error:
        result.reason === "no_key"
          ? "AI explanations aren't switched on yet: the Claude API key is missing from .env.local."
          : "Sorry, the AI couldn't write an explanation right now. Please try again in a minute.",
    };
  }

  const { error } = await supabase.from("match_explanations").upsert({
    project_id: project.id,
    freelancer_id: freelancer.id,
    score: match.score,
    explanation: result.text,
    created_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[explainMatchAction] save:", error.message);
    return { error: "The explanation was written but couldn't be saved. Please try again." };
  }

  revalidatePath(`/projects/${project.id}`);
  return {};
}
