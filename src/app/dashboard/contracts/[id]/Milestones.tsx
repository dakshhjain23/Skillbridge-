import type { Contract } from "@/lib/contracts";
import { formatBudget, formatDate } from "@/lib/projects";
import {
  afterDoneWhen,
  currentMilestone,
  MAX_CRITERIA,
  MAX_MILESTONES,
  MIN_MILESTONES,
  milestoneProgress,
  milestoneStatusLabels,
  milestoneStatusStyles,
  type Milestone,
} from "@/lib/milestones";
import { acceptMilestonePlan, approveMilestone, deliverMilestone, removeCriterion, removeMilestone } from "./actions";
import MilestoneForm from "./MilestoneForm";
import CriterionForm from "./CriterionForm";
import ChangeRequestForm from "./ChangeRequestForm";

const primary =
  "rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background";

const money = (n: number) => formatBudget("fixed", n, n);

// The milestones part of a contract page. Shown for fixed-price contracts:
//   - before a plan is agreed: the client builds it (parts + "done when"
//     points), the freelancer accepts it
//   - after: each part is delivered and approved in order
export default function Milestones({
  contract,
  milestones,
  isClient,
  otherName,
}: {
  contract: Contract;
  milestones: Milestone[];
  isClient: boolean;
  otherName: string;
}) {
  if (contract.budgetType !== "fixed") return null;
  const agreed = contract.milestonesAgreedAt !== null;

  // ---------- Plan agreed: work through the parts ----------
  if (agreed) {
    const current = contract.status === "active" ? currentMilestone(milestones) : null;
    const progress = milestoneProgress(milestones);
    return (
      <section className="mt-8">
        <h2 className="text-lg font-semibold">Milestones</h2>
        <p className="mt-1 text-sm text-muted">
          {progress.approvedCount} of {milestones.length} approved · {money(progress.approvedAmount)} of{" "}
          {money(progress.total)} · plan agreed {formatDate(contract.milestonesAgreedAt!)}
        </p>
        <ol className="mt-4 space-y-3">
          {milestones.map((m, i) => {
            const isCurrent = m.id === current?.id;
            return (
              <li key={m.id} className={`rounded-xl border p-4 ${isCurrent ? "border-brand" : "border-border"}`}>
                <MilestoneHeader milestone={m} number={i + 1} notStarted={m.status === "pending" && !isCurrent} />
                <DoneWhenList milestone={m} />
                <ChangeHistory milestone={m} />
                {isCurrent && (
                  <CurrentActions milestone={m} contractId={contract.id} isClient={isClient} otherName={otherName} />
                )}
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  // ---------- No agreed plan yet ----------
  // Milestones can only be planned while the work is in progress.
  if (contract.status !== "active") return null;

  const total = milestones.reduce((sum, m) => sum + m.amount, 0);
  const remaining = Math.round((contract.amount - total) * 100) / 100;
  const missingCriteria = milestones.filter((m) => m.criteria.length === 0);
  const ready = milestones.length >= MIN_MILESTONES && remaining === 0 && missingCriteria.length === 0;

  if (!isClient) {
    if (milestones.length === 0) return null; // nothing proposed yet
    return (
      <section className="mt-8 rounded-2xl border border-brand/40 bg-brand-soft p-5">
        <h2 className="text-lg font-semibold">Proposed milestone plan</h2>
        <p className="mt-1 text-sm text-muted">
          {otherName} wants to split this work into parts, each with clear &ldquo;done when&rdquo; points. You&apos;d
          deliver the parts one at a time, and each is approved separately. Read the points carefully: once you accept,
          the plan and its points are locked, and they decide when each part counts as done.
        </p>
        <PlanList milestones={milestones} />
        {ready ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <form action={acceptMilestonePlan.bind(null, contract.id)}>
              <button type="submit" className={primary}>
                Accept this plan
              </button>
            </form>
            <span className="text-sm text-muted">Not right? Message {otherName} below before accepting.</span>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">
            {otherName} is still writing the plan ({money(total)} of {money(contract.amount)} planned so far).
          </p>
        )}
      </section>
    );
  }

  // Client: build the plan.
  return (
    <section className="mt-8 rounded-2xl border border-border p-5">
      <h2 className="text-lg font-semibold">Milestones (optional)</h2>
      <p className="mt-1 text-sm text-muted">
        Split this work into {MIN_MILESTONES}–{MAX_MILESTONES} parts that {otherName} delivers one at a time, and you
        approve each part separately. The parts must add up to the agreed price of {money(contract.amount)}.
      </p>
      <p className="mt-2 text-sm text-muted">
        Give every part at least one <span className="font-medium text-foreground">&ldquo;done when&rdquo;</span> point:
        a clear, checkable finish line such as &ldquo;Done when the contact form sends an email&rdquo;, not &ldquo;looks
        good&rdquo;. Once {otherName} accepts the plan, the parts and points are locked.
      </p>
      {milestones.length > 0 && <PlanList milestones={milestones} contractId={contract.id} editable />}
      <p
        className={`mt-3 text-sm font-medium ${
          ready ? "text-green-700 dark:text-green-300" : "text-amber-700 dark:text-amber-300"
        }`}
      >
        {ready
          ? `✓ Plan complete. Waiting for ${otherName} to accept it.`
          : remaining > 0
            ? `${money(total)} of ${money(contract.amount)} planned: ${money(remaining)} still to assign.`
            : remaining < 0
              ? `The parts add up to ${money(total)}, which is ${money(-remaining)} more than the agreed price. Remove or change a part.`
              : milestones.length < MIN_MILESTONES
                ? `Add at least ${MIN_MILESTONES} parts.`
                : `Add a "done when" point to: ${missingCriteria.map((m) => m.title).join(", ")}.`}
      </p>
      {milestones.length < MAX_MILESTONES && remaining > 0 && (
        <MilestoneForm contractId={contract.id} remaining={remaining} />
      )}
    </section>
  );
}

function MilestoneHeader({
  milestone: m,
  number,
  notStarted,
}: {
  milestone: Milestone;
  number: number;
  notStarted: boolean; // a later part, waiting for the earlier ones
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="font-semibold">
          {number}. {m.title}
        </p>
        <p className="text-sm text-muted">
          {money(m.amount)}
          {m.dueDate && ` · Due ${formatDate(m.dueDate)}`}
          {m.changeRequests > 0 && ` · Changes requested ${m.changeRequests}×`}
          {m.approvedAt && ` · Approved ${formatDate(m.approvedAt)}`}
        </p>
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
          notStarted ? "bg-surface text-muted" : milestoneStatusStyles[m.status]
        }`}
      >
        {notStarted ? "Not started" : milestoneStatusLabels[m.status]}
      </span>
    </div>
  );
}

// The agreed finish lines of one milestone (ticked once it's approved).
function DoneWhenList({ milestone: m }: { milestone: Milestone }) {
  if (m.criteria.length === 0) return null;
  const done = m.status === "approved";
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Done when</p>
      <ul className="mt-1 space-y-1">
        {m.criteria.map((k) => (
          <li key={k.id} className="flex items-start gap-2 text-sm">
            <span aria-hidden="true" className={done ? "text-green-700 dark:text-green-300" : "text-muted"}>
              {done ? "✓" : "○"}
            </span>
            <span>{afterDoneWhen(k.text)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Every "please change something" on this milestone, with its reasons.
function ChangeHistory({ milestone: m }: { milestone: Milestone }) {
  if (m.changeHistory.length === 0) return null;
  return (
    <div className="mt-3 space-y-2">
      {m.changeHistory.map((r) => (
        <div key={r.id} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <p className="font-medium">Changes requested on {formatDate(r.createdAt)}</p>
          {r.unmet.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-muted">
              {r.unmet.map((text, i) => (
                <li key={i}>Not met: {text}</li>
              ))}
            </ul>
          )}
          {r.note && <p className="mt-1 whitespace-pre-line text-muted">&ldquo;{r.note}&rdquo;</p>}
        </div>
      ))}
    </div>
  );
}

// The plan while it's being written (client) or reviewed (freelancer).
function PlanList({
  milestones,
  contractId,
  editable = false,
}: {
  milestones: Milestone[];
  contractId?: string;
  editable?: boolean;
}) {
  return (
    <ol className="mt-4 space-y-3">
      {milestones.map((m, i) => (
        <li key={m.id} className="rounded-lg border border-border bg-background px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">
              <span className="font-semibold">
                {i + 1}. {m.title}
              </span>
              <span className="text-muted">
                {" "}
                · {money(m.amount)}
                {m.dueDate && ` · Due ${formatDate(m.dueDate)}`}
              </span>
            </span>
            {editable && contractId && (
              <form action={removeMilestone.bind(null, m.id, contractId)}>
                <button type="submit" className="text-sm text-muted hover:text-red-700 dark:hover:text-red-300">
                  Remove part
                </button>
              </form>
            )}
          </div>
          {m.criteria.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {m.criteria.map((k) => (
                <li key={k.id} className="flex items-start justify-between gap-3 text-sm">
                  <span>
                    <span className="text-muted">Done when </span>
                    {afterDoneWhen(k.text)}
                  </span>
                  {editable && contractId && (
                    <form action={removeCriterion.bind(null, k.id, contractId)}>
                      <button type="submit" aria-label="Remove this point" className="text-muted hover:text-red-700 dark:hover:text-red-300">
                        ×
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">No &ldquo;done when&rdquo; points yet.</p>
          )}
          {editable && contractId && m.criteria.length < MAX_CRITERIA && (
            <CriterionForm milestoneId={m.id} contractId={contractId} />
          )}
        </li>
      ))}
    </ol>
  );
}

// The buttons for the part being worked on now.
function CurrentActions({
  milestone: m,
  contractId,
  isClient,
  otherName,
}: {
  milestone: Milestone;
  contractId: string;
  isClient: boolean;
  otherName: string;
}) {
  if (m.status === "pending") {
    return isClient ? (
      <p className="mt-3 text-sm text-muted">{otherName} is working on this part.</p>
    ) : (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <form action={deliverMilestone.bind(null, m.id, contractId)}>
          <button type="submit" className={primary}>
            Mark this milestone delivered
          </button>
        </form>
        <span className="text-sm text-muted">
          {m.criteria.length > 0
            ? "Check every “done when” point first, and send the files or link in a message."
            : "Send the files or link in a message first."}
        </span>
      </div>
    );
  }
  if (m.status === "delivered") {
    return isClient ? (
      <div className="mt-3">
        {m.criteria.length > 0 && (
          <p className="mb-2 text-sm text-muted">Check the delivered work against each &ldquo;done when&rdquo; point above.</p>
        )}
        <div className="flex flex-wrap items-start gap-2">
          <form action={approveMilestone.bind(null, m.id, contractId)}>
            <button type="submit" className={primary}>
              Approve milestone
            </button>
          </form>
          <ChangeRequestForm milestoneId={m.id} contractId={contractId} criteria={m.criteria} />
        </div>
      </div>
    ) : (
      <p className="mt-3 text-sm text-muted">Waiting for {otherName} to approve this part.</p>
    );
  }
  return null;
}
