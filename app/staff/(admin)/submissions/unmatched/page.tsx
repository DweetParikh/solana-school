import Link from "next/link";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { listUnmatched } from "@/lib/github/unmatched";
import { assignUnmatchedAction, dismissUnmatchedAction, rematchUnmatchedAction } from "../actions";

export default async function Page({ searchParams }: PageProps<"/staff/submissions/unmatched">) {
  const viewer = await requireStaff("ta");
  const rows = await listUnmatched(getDb());
  const { done, error } = await searchParams;

  return (
    <AdminShell
      viewer={viewer}
      path="/submissions"
      title="Unmatched pull requests"
      intro="Pull requests on assignment repositories that couldn't be placed automatically."
      actions={
        <Link href={staffHref("/submissions")} className={buttonClass}>
          Back to queue
        </Link>
      }
    >
      {typeof done === "string" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {done}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      {rows.length === 0 ? (
        <EmptyState title="All matched" />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className={cardClass}>
              <a
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold break-words underline hover:text-green"
              >
                {row.pull.repo} #{row.pull.number}: {row.pull.title}
              </a>
              <p className="mt-1 text-sm break-words text-muted">
                GitHub: {row.pull.authorLogin} · branch {row.pull.branch}
              </p>
              <p className="mt-1 text-sm text-yellow">{row.reason}.</p>

              <form
                action={assignUnmatchedAction.bind(null, row.id)}
                className="mt-3 flex flex-wrap items-end gap-3"
              >
                <label className="min-w-0 flex-1 text-sm font-bold">
                  Student and assignment
                  <select name="choice" defaultValue="" required className={`${inputClass} mt-1`}>
                    <option value="" disabled>
                      {row.choices.length ? "Choose…" : "No eligible students"}
                    </option>
                    {row.choices.map((choice) => (
                      <option
                        key={`${choice.assignmentId}:${choice.userId}`}
                        value={`${choice.assignmentId}:${choice.userId}`}
                      >
                        {choice.student ?? "Unnamed"} · {choice.assignment} ({choice.cohort})
                      </option>
                    ))}
                  </select>
                </label>
                <ConfirmButton
                  message="Assign this pull request? It replaces that student's unapproved one, if any."
                  className={primaryButtonClass}
                >
                  Assign
                </ConfirmButton>
              </form>
              <div className="mt-3 flex flex-wrap gap-3">
                <form action={rematchUnmatchedAction.bind(null, row.id)}>
                  <button type="submit" className={buttonClass}>
                    Try matching again
                  </button>
                </form>
                <form action={dismissUnmatchedAction.bind(null, row.id)}>
                  <button type="submit" className={buttonClass}>
                    Dismiss
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
