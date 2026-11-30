import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getContract, getContractReviews, getMessages, type ContractStatus } from "@/lib/contracts";
import { formatBudget, formatDate } from "@/lib/projects";
import { completeContract, markDelivered, requestChanges } from "./actions";
import ContractStatusBadge from "@/components/ContractStatusBadge";
import Stars from "@/components/Stars";
import MessageComposer from "./MessageComposer";
import ReviewForm from "./ReviewForm";
import Milestones from "./Milestones";
import { getMilestones } from "@/lib/milestones";

export const metadata: Metadata = { title: "Contract" };

// Private: one contract, seen only by its client and freelancer.
export default function ContractPage({ params }: PageProps<"/dashboard/contracts/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Link href="/dashboard/contracts" className="text-sm text-muted hover:text-foreground">
        ← My contracts
      </Link>
      <Suspense fallback={<p className="mt-6 text-muted">Loading contract…</p>}>
        <ContractView params={params} />
      </Suspense>
    </div>
  );
}

const STEPS: { status: ContractStatus; label: string }[] = [
  { status: "active", label: "Work in progress" },
  { status: "delivered", label: "Delivered" },
  { status: "completed", label: "Approved & completed" },
];

const timeFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

async function ContractView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect(`/login?next=/dashboard/contracts/${id}`);

  const contract = await getContract(supabase, id);
  if (!contract) notFound(); // doesn't exist, or the visitor isn't part of it

  const [messages, reviews, milestones] = await Promise.all([
    getMessages(supabase, contract.id),
    getContractReviews(supabase, contract.id),
    getMilestones(supabase, contract.id),
  ]);
  const byMilestones = contract.milestonesAgreedAt !== null;

  const isClient = userId === contract.clientId;
  const otherName = isClient ? contract.freelancerName : contract.clientName;
  const otherId = isClient ? contract.freelancerId : contract.clientId;
  const myReview = reviews.find((r) => r.reviewerId === userId);
  const stepIndex = STEPS.findIndex((s) => s.status === contract.status);

  return (
    <article className="mt-4">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <ContractStatusBadge status={contract.status} />
          <span className="text-sm text-muted">Started {formatDate(contract.createdAt)}</span>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">
          {contract.project ? (
            <Link href={`/projects/${contract.project.id}`} className="hover:text-brand">
              {contract.project.title}
            </Link>
          ) : (
            "Contract"
          )}
        </h1>
        <p className="mt-2 text-muted">
          {isClient ? "Freelancer: " : "Client: "}
          {isClient ? (
            <Link href={`/freelancers/${contract.freelancerId}`} className="text-brand hover:underline">
              {otherName}
            </Link>
          ) : (
            otherName
          )}{" "}
          · Agreed price {formatBudget(contract.budgetType, contract.amount, contract.amount)}
        </p>
      </header>

      {/* Progress steps */}
      {contract.status !== "cancelled" && (
        <ol className="mt-8 grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
          {STEPS.map((step, i) => (
            <li
              key={step.status}
              className={`rounded-lg border px-2 py-3 ${
                i <= stepIndex ? "border-brand bg-brand-soft font-semibold text-brand" : "border-border text-muted"
              }`}
            >
              {i + 1}. {step.label}
            </li>
          ))}
        </ol>
      )}

      {/* What can I do next? */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-5">
        {byMilestones && contract.status === "active" ? (
          <p className="text-sm">
            <span className="font-semibold">This work is delivered milestone by milestone.</span>{" "}
            <span className="text-muted">
              When the last milestone is approved, the contract completes automatically.
            </span>
          </p>
        ) : (
          <NextStep contractId={contract.id} status={contract.status} isClient={isClient} otherName={otherName} />
        )}
      </section>

      {/* Milestones (fixed-price contracts only) */}
      <Milestones contract={contract} milestones={milestones} isClient={isClient} otherName={otherName} />

      {/* Messages */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold">Messages</h2>
        <div className="mt-3 max-h-[28rem] space-y-3 overflow-y-auto rounded-2xl border border-border p-4">
          {messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No messages yet. Say hello to {otherName}!</p>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === userId;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                      mine ? "bg-brand text-white dark:text-background" : "bg-surface"
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.body}</p>
                    <p className={`mt-1 text-[11px] ${mine ? "opacity-80" : "text-muted"}`}>
                      {mine ? "You" : m.senderName} · {timeFormat.format(new Date(m.createdAt))} UTC
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
        {contract.status !== "cancelled" && <MessageComposer contractId={contract.id} />}
      </section>

      {/* Reviews (after completion) */}
      {contract.status === "completed" && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Reviews</h2>
          <div className="mt-3 space-y-4">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars rating={r.rating} />
                  <span className="text-sm font-medium">{r.reviewerId === userId ? "Your review" : `${r.reviewerName}'s review`}</span>
                </div>
                {r.comment && <p className="mt-2 whitespace-pre-line text-sm text-muted">{r.comment}</p>}
              </div>
            ))}
            {!myReview && (
              <div className="rounded-2xl border border-border p-5">
                <ReviewForm contractId={contract.id} revieweeId={otherId} revieweeName={otherName} />
              </div>
            )}
          </div>
        </section>
      )}
    </article>
  );
}

// The buttons (or message) for the current step, depending on who's looking.
function NextStep({
  contractId,
  status,
  isClient,
  otherName,
}: {
  contractId: string;
  status: ContractStatus;
  isClient: boolean;
  otherName: string;
}) {
  const primary =
    "rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover dark:text-background";
  const secondary = "rounded-lg border border-border bg-background px-4 py-2 text-sm hover:bg-surface";

  if (status === "active") {
    return isClient ? (
      <p className="text-sm">
        <span className="font-semibold">{otherName} is working on it.</span>{" "}
        <span className="text-muted">You&apos;ll be able to approve the work once it&apos;s delivered.</span>
      </p>
    ) : (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold">Finished the work?</span>{" "}
          <span className="text-muted">Let {otherName} know it&apos;s ready to review.</span>
        </p>
        <form action={markDelivered.bind(null, contractId)}>
          <button type="submit" className={primary}>
            Mark as delivered
          </button>
        </form>
      </div>
    );
  }

  if (status === "delivered") {
    return isClient ? (
      <div className="space-y-3">
        <p className="text-sm">
          <span className="font-semibold">{otherName} has delivered the work.</span>{" "}
          <span className="text-muted">Check it, then approve it or ask for changes.</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <form action={completeContract.bind(null, contractId)}>
            <button type="submit" className={primary}>
              Approve &amp; complete
            </button>
          </form>
          <form action={requestChanges.bind(null, contractId)}>
            <button type="submit" className={secondary}>
              Ask for changes
            </button>
          </form>
        </div>
      </div>
    ) : (
      <p className="text-sm">
        <span className="font-semibold">Delivered!</span>{" "}
        <span className="text-muted">Waiting for {otherName} to approve the work.</span>
      </p>
    );
  }

  if (status === "completed") {
    return (
      <p className="text-sm">
        <span className="font-semibold">🎉 This contract is complete.</span>{" "}
        <span className="text-muted">Leave a review below to help others on SkillBridge.</span>
      </p>
    );
  }

  return <p className="text-sm text-muted">This contract was cancelled.</p>;
}
