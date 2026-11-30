// ============================================================
// SkillBridge match score: how well does a freelancer fit a project?
//
// Layer 1 of AI matching: clear, rule-based scoring from 0 to 100.
// Every point can be explained, which makes results easy to trust
// and easy to test. Later layers (smarter skill matching and
// AI-written explanations) build on top of this.
//
//   Skills      up to 60 points  share of the project's skills they have
//   Experience  up to 15 points  years of experience vs. the level needed
//   Budget      up to 15 points  their hourly rate vs. the budget
//   Category    up to 10 points  same main category as the project
//
// This file has no imports, so it can be tested on its own.
// ============================================================

export type MatchProject = {
  skillIds: number[];
  categoryId: number | null;
  budgetType: "fixed" | "hourly";
  budgetMin: number;
  budgetMax: number;
  experienceLevel: "entry" | "intermediate" | "expert";
};

export type MatchFreelancer = {
  skillIds: number[];
  categoryId: number | null;
  hourlyRate: number | null;
  yearsExperience: number | null;
  isAvailable: boolean;
};

export type MatchResult = {
  score: number; // 0–100
  parts: { skills: number; experience: number; budget: number; category: number };
  matchedSkillIds: number[];
  reasons: string[]; // plain-English explanation, best points first
};

export const POINTS = { skills: 60, experience: 15, budget: 15, category: 10 };

// Years of experience we expect for each level.
export const YEARS_NEEDED = { entry: 0, intermediate: 2, expert: 5 };

const LEVEL_WORDS = { entry: "entry-level", intermediate: "intermediate", expert: "expert" };

export function scoreMatch(project: MatchProject, freelancer: MatchFreelancer): MatchResult {
  const reasons: string[] = [];

  // ---- Skills (60) ----
  const freelancerSkills = new Set(freelancer.skillIds);
  const matchedSkillIds = project.skillIds.filter((id) => freelancerSkills.has(id));
  const skillShare = project.skillIds.length === 0 ? 0 : matchedSkillIds.length / project.skillIds.length;
  const skills = POINTS.skills * skillShare;
  if (project.skillIds.length > 0) {
    reasons.push(`Has ${matchedSkillIds.length} of ${project.skillIds.length} required skills`);
  }

  // ---- Experience (15) ----
  const needed = YEARS_NEEDED[project.experienceLevel];
  const years = freelancer.yearsExperience;
  let experience: number;
  if (years === null) {
    experience = POINTS.experience / 3; // unknown: small benefit of the doubt
    reasons.push("Experience not listed");
  } else if (years >= needed) {
    experience = POINTS.experience;
    reasons.push(`${years} ${years === 1 ? "year" : "years"} of experience, enough for ${LEVEL_WORDS[project.experienceLevel]} work`);
  } else {
    experience = POINTS.experience * (years / needed);
    reasons.push(`${years} ${years === 1 ? "year" : "years"} of experience (${needed}+ suggested for ${LEVEL_WORDS[project.experienceLevel]} work)`);
  }

  // ---- Budget (15) ----
  let budget: number;
  const rate = freelancer.hourlyRate;
  if (rate === null) {
    budget = POINTS.budget / 3;
    reasons.push("Hourly rate not listed");
  } else if (project.budgetType === "hourly") {
    if (rate <= project.budgetMax) {
      budget = POINTS.budget;
      reasons.push(`$${rate}/hr fits the hourly budget`);
    } else {
      // Lose points the further above budget they are; zero at double the max.
      const over = (rate - project.budgetMax) / project.budgetMax;
      budget = POINTS.budget * Math.max(0, 1 - over);
      reasons.push(`$${rate}/hr is above the $${project.budgetMax}/hr budget`);
    }
  } else {
    // Fixed-price projects: we can't compare an hourly rate directly,
    // so this part is neutral (two-thirds of the points) for now.
    budget = (POINTS.budget * 2) / 3;
  }

  // ---- Category (10) ----
  const category =
    project.categoryId !== null && project.categoryId === freelancer.categoryId ? POINTS.category : 0;
  if (category > 0) reasons.push("Works in the same category");

  const total = skills + experience + budget + category;
  // Freelancers who aren't taking new work drop well down the list.
  const score = Math.round(freelancer.isAvailable ? total : total * 0.5);
  if (!freelancer.isAvailable) reasons.push("Not taking new work right now");

  return {
    score,
    parts: {
      skills: Math.round(skills),
      experience: Math.round(experience),
      budget: Math.round(budget),
      category,
    },
    matchedSkillIds,
    reasons,
  };
}

// Sort best first. Ties go to the one with more matched skills.
export function rankMatches<T extends { match: MatchResult }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => b.match.score - a.match.score || b.match.matchedSkillIds.length - a.match.matchedSkillIds.length,
  );
}
