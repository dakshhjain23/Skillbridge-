import { statusLabels, statusStyles, type ProjectStatus } from "@/lib/projects";

export default function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyles[status]}`}>
      {statusLabels[status]}
    </span>
  );
}
