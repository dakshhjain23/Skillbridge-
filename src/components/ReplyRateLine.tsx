import type { describeReplyRate } from "@/lib/antiGhosting";

const toneStyles = {
  good: "text-green-700 dark:text-green-300",
  ok: "text-amber-700 dark:text-amber-300",
  poor: "text-red-700 dark:text-red-300",
  new: "text-muted",
};

// "💬 Replies to 90% of proposals within 7 days (9 of 10)"
export default function ReplyRateLine({
  rate,
  className = "",
}: {
  rate: ReturnType<typeof describeReplyRate>;
  className?: string;
}) {
  return (
    <p className={`text-sm ${toneStyles[rate.tone]} ${className}`}>
      <span aria-hidden="true">💬 </span>
      {rate.text}
    </p>
  );
}
