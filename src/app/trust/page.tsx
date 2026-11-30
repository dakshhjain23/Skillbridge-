import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getPublicStats, type PublicStats } from "@/lib/publicStats";
import { POINTS } from "@/lib/matching/score";
import { REPLY_WINDOW_DAYS } from "@/lib/antiGhosting";

export const metadata: Metadata = {
  title: "Trust & numbers",
  description: "How SkillBridge works, in public: live marketplace numbers and the promises we keep.",
};

// Public page: live marketplace numbers + the promises SkillBridge makes.
// To change a promise, edit the PROMISES list below.
export default function TrustPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-wider text-brand">Trust &amp; numbers</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">How SkillBridge works, in public</h1>
      <p className="mt-3 max-w-3xl text-lg text-muted">
        Big freelance platforms don&apos;t publish whether projects actually get filled, whether clients reply, or how
        their rankings work. We do. These numbers update live from the marketplace itself.
      </p>

      <Suspense fallback={<p className="mt-10 text-muted">Loading live numbers…</p>}>
        <LiveNumbers />
      </Suspense>

      <section className="mt-16">
        <h2 className="text-2xl font-bold tracking-tight">Our promises</h2>
        <p className="mt-1 text-muted">Rules we hold ourselves to. Most of them are enforced by the site itself.</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {PROMISES.map((p) => (
            <li key={p.title} className="rounded-xl border border-border p-5">
              <p className="font-semibold">
                <span aria-hidden="true">{p.icon} </span>
                {p.title}
              </p>
              <p className="mt-2 text-sm text-muted">{p.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-bold tracking-tight">How the match score is calculated</h2>
        <p className="mt-1 max-w-3xl text-muted">
          Every freelancer gets a 0–100 score for every project, and both sides see the reasons. The formula is the same
          for everyone and can&apos;t be bought.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-5">
          {SCORE_PARTS.map((s) => (
            <li key={s.label} className="rounded-xl border border-border p-4 text-center">
              <p className="text-2xl font-bold text-brand">{s.points}%</p>
              <p className="mt-1 text-sm font-medium">{s.label}</p>
              <p className="mt-1 text-xs text-muted">{s.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-16 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand/40 bg-brand-soft p-6">
        <p className="font-semibold">Ready to try a fairer marketplace?</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/signup?role=client"
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background"
          >
            I want to hire
          </Link>
          <Link href="/signup?role=freelancer" className="rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-semibold hover:bg-surface">
            I want to work
          </Link>
        </div>
      </section>
    </div>
  );
}

const PROMISES = [
  {
    icon: "⚖️",
    title: "Ranking can't be bought",
    text: "No paid boosts, no featured slots for sale. Every freelancer is ranked by the same public match-score formula shown below.",
  },
  {
    icon: "🆓",
    title: "Free to apply",
    text: "Freelancers never pay to send a proposal. SkillBridge is free while in early access; if fees are ever added, they'll be shown up front, before you commit to anything.",
  },
  {
    icon: "💬",
    title: "No ghosting",
    text: `Every project shows how often its client replies. Proposals nobody answers close after ${REPLY_WINDOW_DAYS} days, and applicants are told, so nobody waits forever.`,
  },
  {
    icon: "✅",
    title: "Clear “done when” scope",
    text: "Milestones come with checkable finish lines that both sides agree before work starts, and every change request must say which point isn't met.",
  },
  {
    icon: "🔎",
    title: "Scores based on real work",
    text: "Track records come from completed SkillBridge projects, not from keywords. Skills proven on finished work count for more.",
  },
  {
    icon: "🛡️",
    title: "Fair treatment",
    text: "If we ever have to restrict an account, we'll explain why, show what it's based on, and give you a way to appeal.",
  },
];

const SCORE_PARTS = [
  { label: "Skills", points: POINTS.skills, note: "proven skills count more" },
  { label: "Track record", points: POINTS.track, note: "completion, on time, rating" },
  { label: "Budget fit", points: POINTS.budget, note: "rate vs. project budget" },
  { label: "Experience", points: POINTS.experience, note: "years vs. level wanted" },
  { label: "Category", points: POINTS.category, note: "main area of work" },
];

async function LiveNumbers() {
  const supabase = await createClient();
  const stats = await getPublicStats(supabase);
  if (!stats) {
    return <p className="mt-10 text-muted">Live numbers are not available right now.</p>;
  }
  const min = stats.min_sample;
  return (
    <section className="mt-10">
      <div className="grid gap-4 sm:grid-cols-3">
        <Total value={stats.totals.projects} label="projects posted" />
        <Total value={stats.totals.completed_contracts} label="projects completed" />
        <Total value={stats.totals.freelancers} label="freelancers with a profile" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <RateCard
          name="Projects that hire within 14 days"
          rate={stats.fill_14d}
          min={min}
          unit="projects"
          explain="The single best sign that a marketplace works for clients."
        />
        <RateCard
          name="Proposals answered within 7 days"
          rate={stats.client_reply_7d}
          min={min}
          unit="proposals"
          explain="Clients accepting or declining, instead of leaving freelancers waiting."
        />
        <RateCard
          name="Contracts completed"
          rate={stats.completion}
          min={min}
          unit="finished contracts"
          explain="Finished contracts that ended approved rather than cancelled."
        />
        <RateCard
          name="Delivered on time"
          rate={stats.on_time}
          min={min}
          unit="completed contracts with a deadline"
          explain="Completed work delivered by the project's deadline."
        />
        <MedianCard stats={stats} min={min} />
      </div>
      <p className="mt-4 text-xs text-muted">
        Each rate appears once it&apos;s based on at least {min} cases, so a few early examples can&apos;t mislead
        anyone. Updated {formatTime(stats.generated_at)} UTC.
      </p>
    </section>
  );
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(
    new Date(iso),
  );
}

function Total({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <p className="text-3xl font-bold tracking-tight">{value.toLocaleString("en-US")}</p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}

// A rate, or "collecting data" with a progress bar until there's enough.
function RateCard({
  name,
  rate,
  min,
  unit,
  explain,
}: {
  name: string;
  rate: { sample: number; count: number | null };
  min: number;
  unit: string;
  explain: string;
}) {
  const ready = rate.count !== null && rate.sample > 0;
  return (
    <div className="rounded-xl border border-border p-5">
      <p className="text-sm font-medium text-muted">{name}</p>
      {ready ? (
        <>
          <p className="mt-2 text-3xl font-bold tracking-tight">{Math.round((rate.count! / rate.sample) * 100)}%</p>
          <p className="text-xs text-muted">
            {rate.count} of {rate.sample} {unit}
          </p>
        </>
      ) : (
        <Collecting sample={rate.sample} min={min} unit={unit} />
      )}
      <p className="mt-3 text-sm text-muted">{explain}</p>
    </div>
  );
}

function MedianCard({ stats, min }: { stats: PublicStats; min: number }) {
  const w = stats.first_proposal_hours;
  const value =
    w.median === null ? null : w.median < 48 ? `${w.median} h` : `${Math.round((w.median / 24) * 10) / 10} days`;
  return (
    <div className="rounded-xl border border-border p-5">
      <p className="text-sm font-medium text-muted">Typical wait for a first proposal</p>
      {value ? (
        <>
          <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
          <p className="text-xs text-muted">median of {w.sample} projects</p>
        </>
      ) : (
        <Collecting sample={w.sample} min={min} unit="projects" />
      )}
      <p className="mt-3 text-sm text-muted">How long a client waits before the first freelancer applies.</p>
    </div>
  );
}

function Collecting({ sample, min, unit }: { sample: number; min: number; unit: string }) {
  return (
    <>
      <p className="mt-2 text-lg font-semibold">Collecting data</p>
      <div className="mt-2 h-2 rounded-full bg-surface">
        <div className="h-2 rounded-full bg-brand" style={{ width: `${Math.min(100, (sample / min) * 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        {sample} of {min} {unit} needed
      </p>
    </>
  );
}
