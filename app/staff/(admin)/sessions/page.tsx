import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { cohortOptions } from "@/lib/admin/resource";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";

export default async function Page({ searchParams }: PageProps<"/staff/sessions">) {
  const viewer = await requireStaff("ta");
  const params = await searchParams;
  const cohortId = z.uuid().safeParse(params.class).data;
  const db = getDb();
  const [rows, cohorts] = await Promise.all([
    db
      .select({
        id: s.classSessions.id,
        week: s.classSessions.week,
        title: s.classSessions.title,
        startsAt: s.classSessions.startsAt,
        timezone: s.classSessions.timezone,
        isDemoDay: s.classSessions.isDemoDay,
        hasLink: sql<boolean>`${s.classSessions.meetUrl} is not null`,
        cohort: s.cohorts.name,
      })
      .from(s.classSessions)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.classSessions.cohortId))
      .where(cohortId ? eq(s.classSessions.cohortId, cohortId) : undefined)
      .orderBy(asc(s.classSessions.startsAt)),
    cohortOptions(db),
  ]);

  return (
    <AdminShell
      viewer={viewer}
      path="/sessions"
      title="Sessions"
      intro="Each time is shown in the timezone it was scheduled in."
      actions={
        <Link href={staffHref("/sessions/new")} className={primaryButtonClass}>
          New session
        </Link>
      }
    >
      {params.done === "deleted" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Deleted.
        </p>
      )}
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
        <button type="submit" className={buttonClass}>
          Filter
        </button>
      </form>

      {rows.length === 0 ? (
        <div className="mt-5">
          <EmptyState title="No sessions yet" />
        </div>
      ) : (
        <ul className="mt-5 space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}
            >
              <span className="min-w-0">
                <b className="block">{row.title}</b>
                <span className="block text-sm text-muted">
                  {row.cohort} · week {row.week} ·{" "}
                  {formatDateTime(row.startsAt.toISOString(), row.timezone)}
                  {row.isDemoDay && <span className="text-yellow"> · Demo Day</span>}
                  {!row.hasLink && <span className="text-orange"> · no Meet link</span>}
                </span>
              </span>
              <span className="flex gap-2">
                <Link href={staffHref(`/sessions/${row.id}`)} className={buttonClass}>
                  Edit<span className="sr-only"> {row.title}</span>
                </Link>
                <Link href={staffHref(`/sessions/${row.id}/attendance`)} className={buttonClass}>
                  Attendance<span className="sr-only"> for {row.title}</span>
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
