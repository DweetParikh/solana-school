import Link from "next/link";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, primaryButtonClass } from "@/components/admin/ui";
import { openCohorts } from "@/lib/admissions/applications";
import { staffHref } from "@/lib/admin/href";
import { listWaitlist } from "@/lib/admin/waitlist-export";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { announcementRecipients } from "@/lib/waitlist";
import { announceAction } from "../actions";

type Row = Awaited<ReturnType<typeof listWaitlist>>[number];

const state = (row: Row) =>
  row.unsubscribedAt ? "unsubscribed" : row.confirmedAt ? "confirmed" : "not confirmed";

export default async function Page({ searchParams }: PageProps<"/staff/waitlist">) {
  const viewer = await requireStaff("mentor");
  const db = getDb();
  const [rows, open] = await Promise.all([listWaitlist(db), openCohorts(db, new Date())]);
  const announcements = await Promise.all(
    open.map(async (cohort) => ({
      ...cohort,
      recipients: (await announcementRecipients(db, cohort.id)).length,
    })),
  );
  const { queued, error } = await searchParams;
  const confirmed = rows.filter((row) => state(row) === "confirmed").length;

  return (
    <AdminShell
      viewer={viewer}
      path="/waitlist"
      title="Waitlist"
      intro="Only confirmed addresses get announcements."
      actions={
        // A plain link: this downloads a file rather than opening a page.
        <a href={staffHref("/waitlist/export")} className={buttonClass} download>
          Export CSV
        </a>
      }
    >
      {typeof queued === "string" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {queued === "0"
            ? "Everyone eligible has already been sent this announcement."
            : `${Number(queued)} announcement emails queued. Check progress under Emails.`}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}

      <p className={cardClass}>
        <b>{rows.length}</b> {rows.length === 1 ? "signup" : "signups"}, <b>{confirmed}</b>{" "}
        confirmed
      </p>

      <section className="mt-6">
        <h2 className="text-xl font-bold">“Applications are open” email</h2>
        {announcements.length === 0 ? (
          <p className="mt-2 text-muted">
            No class is taking applications. Set a class&apos;s status to “applications open” under{" "}
            <Link href={staffHref("/cohorts")} className="underline hover:text-green">
              Classes
            </Link>{" "}
            first.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {announcements.map((cohort) => (
              <li
                key={cohort.id}
                className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}
              >
                <span>
                  <b>{cohort.name}</b>
                  <span className="block text-sm text-muted">
                    {cohort.recipients} confirmed{" "}
                    {cohort.recipients === 1 ? "address" : "addresses"}. Nobody gets it twice.
                  </span>
                </span>
                <form action={announceAction}>
                  <input type="hidden" name="cohortId" value={cohort.id} />
                  <ConfirmButton
                    message={`Email everyone on the list who hasn't had this yet that applications for ${cohort.name} are open?`}
                    className={primaryButtonClass}
                  >
                    Send announcement
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="mt-8 text-xl font-bold">Signups</h2>
      <ul className="mt-2 divide-y divide-border-subtle">
        {rows.slice(0, 200).map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span className="break-all">{row.email}</span>
            <span className="text-muted">
              {row.cohort ?? "No class"} · {row.createdAt.toISOString().slice(0, 10)} · {state(row)}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > 200 && (
        <p className="mt-3 text-sm text-muted">Showing the newest 200. The export has them all.</p>
      )}
    </AdminShell>
  );
}
