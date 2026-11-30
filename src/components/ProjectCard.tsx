import Link from "next/link";
import { experienceLabels, formatBudget, formatDate, type Project } from "@/lib/projects";
import type { describeReplyRate } from "@/lib/antiGhosting";
import ReplyRateLine from "@/components/ReplyRateLine";

// A short summary of a project, used in lists.
export default function ProjectCard({
  project,
  replyRate,
}: {
  project: Project;
  replyRate?: ReturnType<typeof describeReplyRate>;
}) {
  return (
    <article className="rounded-xl border border-border p-5 transition-colors hover:border-brand">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">
          <Link href={`/projects/${project.id}`} className="hover:text-brand">
            {project.title}
          </Link>
        </h2>
        <span className="font-semibold">{formatBudget(project.budgetType, project.budgetMin, project.budgetMax)}</span>
      </div>
      <p className="mt-1 text-sm text-muted">
        {project.category?.name ?? "Other"} · {experienceLabels[project.experienceLevel]} ·{" "}
        {project.budgetType === "hourly" ? "Hourly" : "Fixed price"} · Posted {formatDate(project.createdAt)}
      </p>
      {replyRate && <ReplyRateLine rate={replyRate} className="mt-1" />}
      {/* line-clamp-2 shows only the first two lines of the description */}
      <p className="mt-3 line-clamp-2 text-sm text-muted">{project.description}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {project.skills.map((skill) => (
          <li key={skill.id} className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
            {skill.name}
          </li>
        ))}
      </ul>
    </article>
  );
}
