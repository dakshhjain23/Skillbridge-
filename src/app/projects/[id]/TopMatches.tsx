import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMatchesForProject } from "@/lib/matching";
import type { Project } from "@/lib/projects";
import { MatchBadge, MatchReasons } from "@/components/MatchScore";
import ExplainButton from "./ExplainButton";

// Claude's explanation for one match: the saved one if it's still current,
// otherwise a button to ask for one.
function AiExplanation({
  projectId,
  freelancerId,
  currentScore,
  saved,
}: {
  projectId: string;
  freelancerId: string;
  currentScore: number;
  saved?: { score: number; explanation: string };
}) {
  // No Claude key in .env.local: the AI feature is switched off, so don't
  // show a button that can't work. It appears by itself once a key is added.
  const upToDate = saved !== undefined && saved.score === currentScore;
  if (!process.env.ANTHROPIC_API_KEY && !upToDate) return null;

  if (upToDate) {
    return (
      <div className="mt-4 rounded-lg bg-brand-soft p-3 text-sm">
        <p className="text-xs font-semibold text-brand">✨ AI summary</p>
        <p className="mt-1 leading-6">{saved.explanation}</p>
      </div>
    );
  }
  return (
    <ExplainButton
      projectId={projectId}
      freelancerId={freelancerId}
      // The score changed since the last explanation (e.g. profile updated).
      label={saved ? "✨ Update AI summary" : "✨ Explain with AI"}
    />
  );
}

// Shown to the project's owner while it's open: the freelancers whose
// skills, experience and rate fit this project best.
export default async function TopMatches({ supabase, project }: { supabase: SupabaseClient; project: Project }) {
  const [matches, { data: saved }] = await Promise.all([
    getMatchesForProject(supabase, project, 5),
    // AI explanations written earlier for this project (only the owner can read these).
    supabase.from("match_explanations").select("freelancer_id, score, explanation").eq("project_id", project.id),
  ]);
  const explanations = new Map((saved ?? []).map((row) => [row.freelancer_id as string, row]));
  const projectSkills = new Map(project.skills.map((s) => [s.id, s.name]));

  return (
    <section className="mt-12">
      <h2 className="text-lg font-semibold">Best-matching freelancers</h2>
      <p className="mt-1 text-sm text-muted">
        Ranked by skills (45%, proven skills count more), track record on SkillBridge (20%), rate vs. budget (15%),
        experience (10%) and category (10%).
      </p>

      {matches.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted">
          No strong matches yet. As more freelancers join with these skills, they&apos;ll show up here.
        </p>
      ) : (
        <ol className="mt-4 grid gap-4 md:grid-cols-2">
          {matches.map(({ freelancer, match }, index) => (
            <li key={freelancer.id} className="rounded-xl border border-border p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted">#{index + 1}</p>
                  <Link href={`/freelancers/${freelancer.id}`} className="font-semibold hover:text-brand">
                    {freelancer.fullName}
                  </Link>
                  <p className="truncate text-sm text-muted">{freelancer.headline}</p>
                </div>
                <MatchBadge score={match.score} />
              </div>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {match.matchedSkillIds.map((id) => {
                  const proven = match.provenMatchedSkillIds.includes(id);
                  return (
                    <li
                      key={id}
                      title={proven ? "Used on a completed SkillBridge project" : "Listed on their profile"}
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        proven ? "bg-green-500/15 text-green-700 dark:text-green-300" : "bg-brand-soft text-brand"
                      }`}
                    >
                      {proven && "✓ "}
                      {projectSkills.get(id)}
                    </li>
                  );
                })}
              </ul>
              <MatchReasons match={match} />
              <AiExplanation
                projectId={project.id}
                freelancerId={freelancer.id}
                currentScore={match.score}
                saved={explanations.get(freelancer.id)}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
