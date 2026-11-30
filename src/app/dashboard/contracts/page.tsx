import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { getMyContracts } from "@/lib/contracts";
import { formatBudget, formatDate } from "@/lib/projects";
import ContractStatusBadge from "@/components/ContractStatusBadge";

export const metadata: Metadata = { title: "My contracts" };

// Private: every contract the visitor is part of (as client or freelancer).
export default function MyContractsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">My contracts</h1>
      <p className="mt-2 text-muted">Work in progress and finished jobs. Open one to message the other person.</p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted">Loading your contracts…</p>}>
          <ContractList />
        </Suspense>
      </div>
    </div>
  );
}

async function ContractList() {
  const supabase = await createClient();
  const viewer = await getViewer(supabase);
  if (!viewer) redirect("/login?next=/dashboard/contracts");

  const contracts = await getMyContracts(supabase);

  // Milestone progress for contracts with an agreed plan.
  // (The database only returns milestones on this person's contracts.)
  const { data: milestoneRows } = await supabase.from("contract_milestones").select("contract_id, status");
  const progress = new Map<string, { approved: number; total: number }>();
  for (const row of milestoneRows ?? []) {
    const p = progress.get(row.contract_id) ?? { approved: 0, total: 0 };
    p.total++;
    if (row.status === "approved") p.approved++;
    progress.set(row.contract_id, p);
  }

  if (contracts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
        <p className="text-lg font-semibold">No contracts yet</p>
        <p className="mt-1 text-muted">
          {viewer.role === "client"
            ? "When you accept a freelancer's proposal, the contract appears here."
            : "When a client accepts one of your proposals, the contract appears here."}
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {contracts.map((c) => {
        const otherPerson = viewer.id === c.clientId ? c.freelancerName : c.clientName;
        return (
          <li key={c.id}>
            <Link
              href={`/dashboard/contracts/${c.id}`}
              className="block rounded-xl border border-border p-5 transition-colors hover:border-brand"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="font-semibold">{c.project?.title ?? "Project"}</p>
                <ContractStatusBadge status={c.status} />
              </div>
              <p className="mt-1 text-sm text-muted">
                With {otherPerson} · {formatBudget(c.budgetType, c.amount, c.amount)} · Started {formatDate(c.createdAt)}
                {c.milestonesAgreedAt && progress.has(c.id) && (
                  <> · {progress.get(c.id)!.approved} of {progress.get(c.id)!.total} milestones approved</>
                )}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
