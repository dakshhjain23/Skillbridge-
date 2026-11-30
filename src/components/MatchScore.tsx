import type { MatchResult } from "@/lib/matching/score";

// A coloured "87% match" badge: green for great, amber for good, grey otherwise.
export function MatchBadge({ score }: { score: number }) {
  const style =
    score >= 80
      ? "bg-green-500/15 text-green-700 dark:text-green-300"
      : score >= 60
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-surface text-muted";
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{score}% match</span>;
}

// The plain-English reasons behind a score, as a short list.
export function MatchReasons({ match }: { match: MatchResult }) {
  return (
    <ul className="mt-3 space-y-1 text-sm text-muted">
      {match.reasons.map((reason) => (
        <li key={reason} className="flex gap-2">
          <span aria-hidden className="text-brand">
            •
          </span>
          {reason}
        </li>
      ))}
    </ul>
  );
}
