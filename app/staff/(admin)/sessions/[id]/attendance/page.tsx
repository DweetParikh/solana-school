import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { formatDateTime } from "@/lib/format";
import { attendanceStatuses, getRoster } from "@/lib/schedule/attendance";
import { saveAttendanceAction } from "../../actions";

export default async function Page({
  params,
  searchParams,
}: PageProps<"/staff/sessions/[id]/attendance">) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().safeParse((await params).id).data;
  const roster = id ? await getRoster(getDb(), id) : null;
  if (!roster) notFound();
  const { session, students } = roster;
  const { saved, error } = await searchParams;
  const present = students.filter((student) => student.status === "present").length;

  return (
    <AdminShell
      viewer={viewer}
      path="/sessions"
      title="Attendance"
      intro={`${session.title} · ${session.cohortName} · ${formatDateTime(session.startsAt.toISOString(), session.timezone)}`}
      actions={
        <div className="flex gap-3">
          <Link href={staffHref("/sessions")} className={buttonClass}>
            Back to list
          </Link>
          {/* A plain link reloads, to pick up check-ins made since the page opened. */}
          <a href={staffHref(`/sessions/${session.id}/attendance`)} className={buttonClass}>
            Refresh
          </a>
        </div>
      }
    >
      {typeof saved === "string" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {saved === "0" ? "Nothing changed." : `Saved ${Number(saved)} change(s).`}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      {session.isDemoDay && (
        <p className="mb-4 rounded-lg border border-yellow p-3 text-yellow">
          Demo Day: attendance here is required for a certificate.
        </p>
      )}

      {students.length === 0 ? (
        <EmptyState title="No students yet">
          Students appear here once their applications are accepted.
        </EmptyState>
      ) : (
        <form key={JSON.stringify(students)} action={saveAttendanceAction.bind(null, session.id)}>
          <p className={cardClass}>
            <b>{present}</b> of <b>{students.length}</b> present. This class needs{" "}
            {session.threshold}% attendance.
          </p>
          <ul className="mt-3 divide-y divide-border-subtle">
            {students.map((student) => {
              const { percent, attended, counted } = student.summary;
              const name = student.name || student.github || "Unnamed";
              return (
                <li key={student.userId} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <b className="block break-words">{name}</b>
                    <span className="block text-sm text-muted">
                      {student.github && `${student.github} · `}
                      {percent === null ? (
                        "no finished sessions yet"
                      ) : (
                        <span className={percent < session.threshold ? "text-orange" : undefined}>
                          {percent}% ({attended}/{counted})
                        </span>
                      )}
                      {student.method === "self" && " · checked in"}
                      {student.method === "ta" && " · marked by staff"}
                    </span>
                  </span>
                  <input
                    type="hidden"
                    name={`was:${student.userId}`}
                    value={student.status ?? ""}
                  />
                  <label>
                    <span className="sr-only">Attendance for {name}</span>
                    <select
                      name={`status:${student.userId}`}
                      defaultValue={student.status ?? ""}
                      className={`${inputClass} w-40!`}
                    >
                      <option value="">Not marked</option>
                      {attendanceStatuses.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
          <button type="submit" className={`${primaryButtonClass} mt-4`}>
            Save attendance
          </button>
        </form>
      )}
    </AdminShell>
  );
}
