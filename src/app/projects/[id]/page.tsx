import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { experienceLabels, formatBudget, formatDate, getProject } from "@/lib/projects";
import ProjectStatusBadge from "@/components/ProjectStatusBadge";
import ProposalsForClient from "./ProposalsForClient";
import ApplyBox from "./ApplyBox";
import TopMatches from "./TopMatches";
import { getContractIdForProject } from "@/lib/contracts";
import { closeUnansweredProposals, describeReplyRate, getClientReplyRates, REPLY_WINDOW_DAYS } from "@/lib/antiGhosting";
import ReplyRateLine from "@/components/ReplyRateLine";

export const metadata: Metadata = { title: "Project" };

// Public page for one project: /projects/<id>
export default function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<p className="text-muted">Loading project…</p>}>
        <ProjectView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProjectView({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  // Apply the 14-day no-reply rule first, so nothing below is out of date.
  await closeUnansweredProposals(supabase);
  const [project, viewer] = await Promise.all([getProject(supabase, id), getViewer(supabase)]);
  if (!project) notFound();

  const isOwner = viewer?.id === project.clientId;
  // Freelancers deserve to know if this client actually answers.
  const replyRate = isOwner
    ? null
    : describeReplyRate((await getClientReplyRates(supabase, [project.clientId])).get(project.clientId));
  const justPosted = isOwner && query.posted === "1";
  // Only the client and the hired freelancer can see the contract, so this
  // is null for everyone else.
  const contractId =
    viewer && project.status !== "open" ? await getContractIdForProject(supabase, project.id) : null;

  return (
    <article>
      {contractId && (
        <Link
          href={`/dashboard/contracts/${contractId}`}
          className="mb-8 flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-soft px-5 py-4 hover:border-brand"
        >
          <span>
            <span className="font-semibold text-brand">You have a contract for this project.</span>{" "}
            <span className="text-sm text-muted">Track progress and message each other.</span>
          </span>
          <span className="shrink-0 font-semibold text-brand">Open contract →</span>
        </Link>
      )}
      {justPosted && (
        <p className="mb-8 rounded-lg border border-green-500/40 bg-green-500/10 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          🎉 Your project is live! Freelancers can now find it and send proposals, which will appear below.
        </p>
      )}

      <header>
        <div className="flex flex-wrap items-center gap-3">
          <ProjectStatusBadge status={project.status} />
          {project.category && <span className="text-sm text-muted">{project.category.name}</span>}
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{project.title}</h1>
        <p className="mt-2 text-sm text-muted">
          Posted by {project.clientName} on {formatDate(project.createdAt)}
        </p>
        {replyRate && <ReplyRateLine rate={replyRate} className="mt-2" />}
      </header>

      {project.closedForNoReply && (
        <p className="mt-6 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          {isOwner ? (
            <>
              SkillBridge closed this project because no proposal was answered within {REPLY_WINDOW_DAYS} days, and
              the freelancers who applied were told. You can reopen it from{" "}
              <Link href="/dashboard/projects" className="text-brand hover:underline">
                My projects
              </Link>
              .
            </>
          ) : (
            <>
              This project was closed automatically because the client didn&apos;t answer any proposal within{" "}
              {REPLY_WINDOW_DAYS} days.
            </>
          )}
        </p>
      )}

      <dl className="mt-8 grid gap-4 sm:grid-cols-3">
        <Fact
          label={project.budgetType === "hourly" ? "Hourly budget" : "Fixed budget"}
          value={formatBudget(project.budgetType, project.budgetMin, project.budgetMax)}
        />
        <Fact label="Experience needed" value={experienceLabels[project.experienceLevel]} />
        <Fact label="Deadline" value={project.deadline ? formatDate(project.deadline) : "Flexible"} />
      </dl>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Skills needed</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {project.skills.map((skill) => (
            <li key={skill.id} className="rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand">
              {skill.name}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">About the project</h2>
        <p className="mt-3 whitespace-pre-line leading-7 text-muted">{project.description}</p>
      </section>

      {/* The project's owner sees the best matches (while it's open)
          and the proposals they've received. */}
      {isOwner && project.status === "open" && <TopMatches supabase={supabase} project={project} />}
      {isOwner && <ProposalsForClient supabase={supabase} project={project} />}

      {/* What the visitor can do next depends on who they are. */}
      <aside className="mt-12 rounded-2xl border border-border bg-surface p-6">
        {isOwner ? (
          <>
            <p className="font-semibold">This is your project</p>
            <p className="mt-1 text-sm text-muted">
              Manage it from{" "}
              <Link href="/dashboard/projects" className="text-brand hover:underline">
                My projects
              </Link>
              .
            </p>
          </>
        ) : viewer?.role === "freelancer" ? (
          <ApplyBox
            supabase={supabase}
            project={project}
            freelancerId={viewer.id}
            justApplied={query.applied === "1"}
          />
        ) : viewer ? (
          <p className="text-sm text-muted">Only freelancer accounts can apply to projects.</p>
        ) : (
          <>
            <p className="font-semibold">Want to work on this?</p>
            <p className="mt-1 text-sm text-muted">
              <Link href="/signup?role=freelancer" className="text-brand hover:underline">
                Join as a freelancer
              </Link>{" "}
              or{" "}
              <Link href={`/login?next=/projects/${project.id}`} className="text-brand hover:underline">
                log in
              </Link>{" "}
              to apply.
            </p>
          </>
        )}
      </aside>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}
