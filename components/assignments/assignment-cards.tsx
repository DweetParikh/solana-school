import { GitPullRequest } from "lucide-react";
import { StatusChip } from "@/components/brand/status-chip";
import { TaskCard } from "@/components/brand/task-card";
import type { listAssignmentsFor } from "@/lib/coursework/assignments";
import { DueDate } from "./due-date";

type Assignment = Awaited<ReturnType<typeof listAssignmentsFor>>[number];

/** A card's two-line preview shouldn't show markdown symbols. */
const preview = (markdown: string) =>
  markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

export function AssignmentCards({ assignments, now }: { assignments: Assignment[]; now: Date }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {assignments.map((assignment) => (
        <li key={assignment.id}>
          <TaskCard
            icon={GitPullRequest}
            title={assignment.title}
            description={preview(assignment.brief) || assignment.cohort}
            href={`/dashboard/assignments/${assignment.id}`}
            linkLabel="Open assignment"
            chip={<StatusChip status={assignment.submissionStatus ?? "not_submitted"} />}
          />
          <p className="mt-2 px-1 font-mono text-xs text-muted">
            {assignment.cohort} · <DueDate dueAt={assignment.dueAt} now={now} />
            {!assignment.required && " · Optional"}
          </p>
        </li>
      ))}
    </ul>
  );
}
