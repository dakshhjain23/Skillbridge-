// ============================================================
// SkillBridge match score: how well does a freelancer fit a project?
//
// A clear, rule-based score from 0 to 100. Every point can be
// explained, which makes results easy to trust and easy to test.
//
//   Skills        up to 45 points  share of the project's skills they have;
//                                  a skill PROVEN on a completed project
//                                  counts fully, a skill only listed on
//                                  the profile counts 70%
//   Track record  up to 20 points  completion, on-time delivery and
//                                  reviews on SkillBridge (newcomers get
//                                  a fair neutral 10, not zero)
//   Experience    up to 10 points  years of experience vs. the level needed
//   Budget        up to 15 points  their hourly rate vs. the budget
//   Category      up to 10 points  same main category as the project
//
// Why track record: claimed skills are easy to inflate, so the score
// leans on what people have actually delivered here.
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

// What a freelancer has actually done on SkillBridge (from contracts and reviews).
export type TrackRecord = {
  finishedCount: number; // contracts that ended (completed or cancelled)
  completedCount: number;
  onTimeCount: number; // completed by the project's deadline
  withDeadlineCount: number; // completed contracts that had a deadline
  repeatClients: number; // clients who hired them 2+ times
  reviewCount: number;
  avgRating: number | null; // 1–5
  provenSkillIds: number[]; // their skills used on completed projects
};

export type MatchFreelancer = {
  skillIds: number[];
  categoryId: number | null;
  hourlyRate: number | null;
  yearsExperience: number | null;
  isAvailable: boolean;
  track?: TrackRecord | null; // missing = brand new, no history
};

export type MatchResult = {
  score: number; // 0–100
  parts: { skills: number; track: number; experience: number; budget: number; category: number };
  matchedSkillIds: number[];
  provenMatchedSkillIds: number[];
  reasons: string[]; // plain-English explanation, best points first
};

export const POINTS = { skills: 45, track: 20, experience: 10, budget: 15, category: 10 };

// A listed-but-unproven skill counts 7/10 of a proven one. (Kept as whole
// tenths so the maths is exact and results never flip on rounding.)
export const PROVEN_SKILL_TENTHS = 10;
export const UNPROVEN_SKILL_TENTHS = 7;

// Years of experience we expect for each level.
export const YEARS_NEEDED = { entry: 0, intermediate: 2, expert: 5 };

const LEVEL_WORDS = { entry: "entry-level", intermediate: "intermediate", expert: "expert" };

// How strongly to trust a track record of n finished jobs (0 → 1).
// With 1 job we only move 1/3 of the way from neutral; with 6 jobs, 3/4.
function confidence(n: number) {
  return n / (n + 2);
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function scoreMatch(project: MatchProject, freelancer: MatchFreelancer): MatchResult {
  const reasons: string[] = [];
  const track = freelancer.track ?? null;

  // ---- Skills (45) ----
  const listed = new Set(freelancer.skillIds);
  const proven = new Set(track?.provenSkillIds ?? []);
  const matchedSkillIds = project.skillIds.filter((id) => listed.has(id));
  const provenMatchedSkillIds = matchedSkillIds.filter((id) => proven.has(id));
  const creditTenths = matchedSkillIds.reduce(
    (sum, id) => sum + (proven.has(id) ? PROVEN_SKILL_TENTHS : UNPROVEN_SKILL_TENTHS),
    0,
  );
  const skills =
    project.skillIds.length === 0
      ? 0
      : (POINTS.skills * creditTenths) / (PROVEN_SKILL_TENTHS * project.skillIds.length);
  if (project.skillIds.length > 0) {
    let line = `Has ${matchedSkillIds.length} of ${project.skillIds.length} required skills`;
    if (provenMatchedSkillIds.length > 0) line += ` (${provenMatchedSkillIds.length} proven on completed projects)`;
    reasons.push(line);
  }

  // ---- Track record (20) ----
  // Quality from 0 to 1 using completion, on-time delivery and reviews,
  // pulled toward a neutral 0.5 when there are only a few jobs.
  let trackPoints: number;
  const finished = track?.finishedCount ?? 0;
  if (!track || finished === 0) {
    trackPoints = POINTS.track / 2;
    reasons.push("New on SkillBridge: no completed projects yet");
  } else {
    const completion = track.completedCount / finished;
    const onTime = track.withDeadlineCount > 0 ? track.onTimeCount / track.withDeadlineCount : completion;
    const rating = track.avgRating !== null && track.reviewCount > 0 ? (track.avgRating - 1) / 4 : completion;
    const quality = 0.4 * completion + 0.3 * onTime + 0.3 * rating;
    const c = confidence(finished);
    trackPoints = POINTS.track * (0.5 * (1 - c) + quality * c);

    let line = `${plural(track.completedCount, "project")} completed here`;
    if (track.withDeadlineCount > 0) line += `, ${Math.round((track.onTimeCount / track.withDeadlineCount) * 100)}% on time`;
    if (track.reviewCount > 0 && track.avgRating !== null) line += `, rated ${track.avgRating.toFixed(1)}/5`;
    reasons.push(line);
    if (track.repeatClients > 0) reasons.push(`Rehired by ${plural(track.repeatClients, "client")}`);
  }

  // ---- Experience (10) ----
  const needed = YEARS_NEEDED[project.experienceLevel];
  const years = freelancer.yearsExperience;
  let experience: number;
  if (years === null) {
    experience = POINTS.experience / 3; // unknown: small benefit of the doubt
    reasons.push("Experience not listed");
  } else if (years >= needed) {
    experience = POINTS.experience;
    reasons.push(`${plural(years, "year")} of experience, enough for ${LEVEL_WORDS[project.experienceLevel]} work`);
  } else {
    experience = POINTS.experience * (years / needed);
    reasons.push(`${plural(years, "year")} of experience (${needed}+ suggested for ${LEVEL_WORDS[project.experienceLevel]} work)`);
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
    // Fixed-price projects: an hourly rate can't be compared directly,
    // so this part is neutral (two-thirds of the points).
    budget = (POINTS.budget * 2) / 3;
  }

  // ---- Category (10) ----
  const category =
    project.categoryId !== null && project.categoryId === freelancer.categoryId ? POINTS.category : 0;
  if (category > 0) reasons.push("Works in the same category");

  const total = skills + trackPoints + experience + budget + category;
  // Freelancers who aren't taking new work drop well down the list.
  const score = Math.round(freelancer.isAvailable ? total : total * 0.5);
  if (!freelancer.isAvailable) reasons.push("Not taking new work right now");

  return {
    score,
    parts: {
      skills: Math.round(skills),
      track: Math.round(trackPoints),
      experience: Math.round(experience),
      budget: Math.round(budget),
      category,
    },
    matchedSkillIds,
    provenMatchedSkillIds,
    reasons,
  };
}

// Sort best first. Ties go to the one with more matched skills.
export function rankMatches<T extends { match: MatchResult }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => b.match.score - a.match.score || b.match.matchedSkillIds.length - a.match.matchedSkillIds.length,
  );
}
