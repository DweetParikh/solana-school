import Link from "next/link";
import { asc, count, eq, sql } from "drizzle-orm";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";

export default async function Page({ searchParams }: PageProps<"/staff/assignments">) {
  const viewer = await requireStaff("ta");
  const params = await searchParams;
  const rows = await getDb()
    .select({
      id: s.assignments.id,
      title: s.assignments.title,
      repo: s.assignments.repoFullName,
      dueAt: s.assignments.dueAt,
      dueTimezone: s.assignments.dueTimezone,
      published: s.assignments.published,
      required: s.assignments.required,
      cohort: s.cohorts.name,
      submissions: count(s.submissions.id),
    })
    .from(s.assignments)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.assignments.cohortId))
    .leftJoin(s.submissions, eq(s.submissions.assignmentId, s.assignments.id))
    .groupBy(s.assignments.id, s.cohorts.id)
    .orderBy(asc(s.cohorts.name), sql`${s.assignments.dueAt} asc nulls last`);

  return (
    <AdminShell
      viewer={viewer}
      path="/assignments"
      title="Assignments"
      actions={
        <Link href={staffHref("/assignments/new")} className={primaryButtonClass}>
          New assignment
        </Link>
      }
    >
      {params.done === "deleted" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Deleted.
        </p>
      )}
      {rows.length === 0 ? (
        <EmptyState title="No assignments yet" />
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}
            >
              <span className="min-w-0">
                <b className="block">{row.title}</b>
                <span className="block text-sm break-words text-muted">
                  {row.cohort} · {row.repo ?? "no repository"}
                  {row.dueAt &&
                    ` · due ${formatDateTime(row.dueAt.toISOString(), row.dueTimezone)}`}
                  {" · "}
                  {row.submissions} submitted
                  {!row.required && " · optional"}
                  {!row.published && <span className="text-yellow"> · draft</span>}
                </span>
              </span>
              <Link href={staffHref(`/assignments/${row.id}`)} className={buttonClass}>
                Edit<span className="sr-only"> {row.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
