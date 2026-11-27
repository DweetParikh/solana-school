import Link from "next/link";
import { z } from "zod";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { StatusChip } from "@/components/brand/status-chip";
import { listForReview, reviewStatuses } from "@/lib/admissions/review";
import { cohortOptions } from "@/lib/admin/resource";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";

export default async function Page({ searchParams }: PageProps<"/staff/applications">) {
  const viewer = await requireStaff("ta");
  const params = await searchParams;
  const cohortId = z.uuid().safeParse(params.class).data;
  const status = z.enum(reviewStatuses).safeParse(params.status).data;
  const db = getDb();
  const [rows, cohorts] = await Promise.all([
    listForReview(db, { cohortId, status }),
    cohortOptions(db),
  ]);

  return (
    <AdminShell
      viewer={viewer}
      path="/applications"
      title="Applications"
      intro="Oldest first. Drafts stay private until the applicant submits them."
    >
      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-bold">
          Class
          <select name="class" defaultValue={cohortId ?? ""} className={`${inputClass} mt-1`}>
            <option value="">All classes</option>
            {cohorts.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Status
          <select name="status" defaultValue={status ?? ""} className={`${inputClass} mt-1`}>
            <option value="">Any status</option>
            {reviewStatuses.map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass}>
          Filter
        </button>
      </form>

      <p className="mt-5 text-sm text-muted">
        {rows.length} {rows.length === 1 ? "application" : "applications"}
      </p>
      {rows.length === 0 ? (
        <div className="mt-3">
          <EmptyState title="No applications here" />
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={staffHref(`/applications/${row.id}`)}
                className={`${cardClass} flex flex-wrap items-center justify-between gap-3 hover:border-green`}
              >
                <span className="min-w-0">
                  <b className="block truncate">{String(row.answers.name ?? "Unnamed")}</b>
                  <span className="block text-sm text-muted">
                    {row.cohortName} · {row.submittedAt?.toISOString().slice(0, 10)}
                  </span>
                </span>
                <StatusChip status={row.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
