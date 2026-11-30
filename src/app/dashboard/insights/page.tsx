import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getKpis, getMatchHealth, isAdmin, type Kpis, type MatchHealth } from "@/lib/kpis";

export const metadata: Metadata = { title: "Marketplace insights" };

// Admin-only page: the KPIs that show whether SkillBridge is working.
// The database itself refuses these numbers to anyone not in "admins".
export default function InsightsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Marketplace insights</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Is SkillBridge working? These numbers show whether projects get filled, whether people respond, whether
        work gets delivered, and whether the match score really predicts who gets hired. With few users, every
        percentage is shown next to its counts. Read small numbers with care.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted">Crunching the numbers…</p>}>
        <InsightsContent />
      </Suspense>
    </div>
  );
}

// "60% (3 of 5)", or "—" when there's nothing to measure yet.
function pct(part: number, whole: number) {
  if (!whole) return { value: "—", detail: "not enough data yet" };
  return { value: `${Math.round((part / whole) * 100)}%`, detail: `${part} of ${whole}` };
}

function hours(h: number | null) {
  if (h === null) return { value: "—", detail: "not enough data yet" };
  if (h < 48) return { value: `${h} h`, detail: "median" };
  return { value: `${Math.round((h / 24) * 10) / 10} days`, detail: "median" };
}

async function InsightsContent() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login?next=/dashboard/insights");

  if (!(await isAdmin(supabase))) {
    return (
      <p className="mt-8 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        This page is for SkillBridge admins only.
      </p>
    );
  }

  const [kpis, health] = await Promise.all([getKpis(supabase), getMatchHealth(supabase)]);
  if (!kpis) {
    return (
      <p className="mt-8 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
        Couldn&apos;t load the KPIs. Has the database step <code>0007_track_records_and_kpis.sql</code> been run?
      </p>
    );
  }

  return (
    <div className="mt-10 space-y-12">
      <Liquidity kpis={kpis} />
      <Trust kpis={kpis} />
      <Growth kpis={kpis} />
      {health && <MatchScoreHealth health={health} />}
      <p className="text-xs text-muted">
        Updated {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(kpis.generated_at))} UTC
        · Totals: {kpis.totals.projects} projects, {kpis.totals.proposals} proposals, {kpis.totals.contracts} contracts,{" "}
        {kpis.totals.clients} clients, {kpis.totals.freelancers} freelancers.
      </p>
    </div>
  );
}

function Section({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{intro}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function Kpi({
  name,
  value,
  detail,
  explain,
  better,
}: {
  name: string;
  value: string;
  detail: string;
  explain: string;
  better: "higher" | "lower";
}) {
  return (
    <div className="rounded-xl border border-border p-5">
      <p className="text-sm font-medium text-muted">{name}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
      <p className="text-xs text-muted">{detail}</p>
      <p className="mt-3 text-sm text-muted">{explain}</p>
      <p className="mt-2 text-xs font-medium text-brand">{better === "higher" ? "↑ Higher is better" : "↓ Lower is better"}</p>
    </div>
  );
}

function Liquidity({ kpis }: { kpis: Kpis }) {
  const fill = pct(kpis.fill_14d.filled, kpis.fill_14d.eligible);
  const zero = pct(kpis.zero_proposals_72h.count, kpis.zero_proposals_72h.eligible);
  const three = pct(kpis.three_plus_proposals_48h.count, kpis.three_plus_proposals_48h.eligible);
  const first = hours(kpis.median_hours_to_first_proposal);
  const hire = hours(kpis.median_hours_to_hire);
  return (
    <>
      <Section title="1. Liquidity: do projects find freelancers?" intro="The most important numbers for a young marketplace.">
        <Kpi name="Fill rate (14 days)" {...fill} better="higher" explain="Projects that hired someone within 14 days of posting. The single most important number." />
        <Kpi name="Projects with zero proposals (72 h)" {...zero} better="lower" explain="Projects nobody applied to within 3 days. Shows where freelancers are missing." />
        <Kpi name="Projects with 3+ proposals (48 h)" {...three} better="higher" explain="Clients had a real choice within 2 days." />
        <Kpi name="Time to first proposal" {...first} better="lower" explain="How long a client waits for the first application." />
        <Kpi name="Time to hire" {...hire} better="lower" explain="From posting a project to accepting a proposal." />
      </Section>
      {kpis.fill_14d_by_category.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">Projects counted</th>
                <th className="px-4 py-2 font-medium">Filled in 14 days</th>
                <th className="px-4 py-2 font-medium">Fill rate</th>
              </tr>
            </thead>
            <tbody>
              {kpis.fill_14d_by_category.map((c) => (
                <tr key={c.category} className="border-t border-border">
                  <td className="px-4 py-2">{c.category}</td>
                  <td className="px-4 py-2">{c.eligible}</td>
                  <td className="px-4 py-2">{c.filled}</td>
                  <td className="px-4 py-2 font-semibold">{pct(c.filled, c.eligible).value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Trust({ kpis }: { kpis: Kpis }) {
  const q = kpis.contract_quality;
  return (
    <Section title="2. Trust and quality: do people follow through?" intro="These measure behaviour, which is harder to fake than star ratings.">
      <Kpi name="Client response rate (7 days)" {...pct(kpis.client_response_7d.responded, kpis.client_response_7d.eligible)} better="higher" explain="Proposals a client accepted or declined within a week. SkillBridge's anti-ghosting promise, measured." />
      <Kpi name="Completion rate" {...pct(q.completed, q.finished)} better="higher" explain="Finished contracts that ended approved rather than cancelled." />
      <Kpi name="On-time delivery" {...pct(q.on_time, q.completed_with_deadline)} better="higher" explain="Completed contracts delivered by the project's deadline." />
      <Kpi name="Contracts needing changes" {...pct(q.with_change_requests, q.completed)} better="lower" explain="Completed contracts where the client asked for changes at least once. Often a sign of unclear scope." />
    </Section>
  );
}

function Growth({ kpis }: { kpis: Kpis }) {
  const weeks = kpis.completed_contracts_by_week;
  const maxCount = Math.max(1, ...weeks.map((w) => w.count));
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return (
    <section>
      <h2 className="text-xl font-semibold">3. Growth and retention: is it getting bigger, and do people come back?</h2>
      <p className="mt-1 text-sm text-muted">Agreed contract value is shown until payments are added.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border p-5 lg:col-span-2">
          <p className="text-sm font-medium text-muted">Completed contracts per week (last 8 weeks)</p>
          <ul className="mt-4 space-y-2">
            {weeks.map((w) => (
              <li key={w.week_start} className="grid grid-cols-[5.5rem_1fr_6rem] items-center gap-3 text-xs">
                <span className="text-muted">
                  {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(w.week_start))}
                </span>
                <span className="h-3 rounded-full bg-surface">
                  <span
                    className="block h-3 rounded-full bg-brand"
                    style={{ width: `${(w.count / maxCount) * 100}%` }}
                  />
                </span>
                <span className="text-right">
                  {w.count} · {money.format(Number(w.value))}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4">
          <Kpi name="Repeat clients (90 days)" {...pct(kpis.repeat_clients_90d.hired_again_within_90d, kpis.repeat_clients_90d.clients_who_hired)} better="higher" explain="Clients who hired again within 90 days of their first hire." />
          <Kpi
            name="Active freelancers (30 days)"
            value={String(kpis.supply_30d.active_freelancers)}
            detail={`${pct(kpis.supply_30d.with_active_contract, kpis.supply_30d.active_freelancers).value} have an active contract`}
            better="higher"
            explain="Freelancers who sent a proposal in the last 30 days, and how many are busy."
          />
        </div>
      </div>
    </section>
  );
}

function MatchScoreHealth({ health }: { health: MatchHealth }) {
  return (
    <section>
      <h2 className="text-xl font-semibold">4. Match-score health: does a higher score mean more hires?</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted">
        The core promise of SkillBridge. If matching works, the hire rate should rise from the lowest score band to the
        highest. If it doesn&apos;t, the scoring weights need changing. Scores are recalculated with today&apos;s profiles.
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border p-5 lg:col-span-2">
          <p className="text-sm font-medium text-muted">Hire rate by match-score band</p>
          <ul className="mt-4 space-y-3">
            {health.bands.map((b) => {
              const rate = b.proposals ? b.hired / b.proposals : 0;
              return (
                <li key={b.label} className="grid grid-cols-[4rem_1fr_8rem] items-center gap-3 text-xs">
                  <span className="font-medium">{b.label}</span>
                  <span className="h-3 rounded-full bg-surface">
                    <span className="block h-3 rounded-full bg-brand" style={{ width: `${rate * 100}%` }} />
                  </span>
                  <span className="text-right">
                    {b.proposals ? `${Math.round(rate * 100)}%` : "—"} ({b.hired} of {b.proposals})
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="grid gap-4">
          <Kpi
            name="Hires from the top 5 matches"
            {...pct(health.hiresFromTop5, health.hires)}
            better="higher"
            explain="Hired freelancers who were in the project's top 5 recommendations."
          />
          <Kpi
            name="Average score: hired vs. not"
            value={`${health.avgScoreHired ?? "—"} vs ${health.avgScoreNotHired ?? "—"}`}
            detail="hired · not hired"
            better="higher"
            explain="Hired freelancers should score higher on average."
          />
        </div>
      </div>
    </section>
  );
}
