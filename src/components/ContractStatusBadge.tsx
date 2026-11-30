import { contractStatusLabels, contractStatusStyles, type ContractStatus } from "@/lib/contracts";

export default function ContractStatusBadge({ status }: { status: ContractStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${contractStatusStyles[status]}`}>
      {contractStatusLabels[status]}
    </span>
  );
}
