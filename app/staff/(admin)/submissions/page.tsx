import Link from "next/link";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { CiLabel } from "@/components/admin/ci-label";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { LocalTime } from "@/components/brand/local-time";
import { StatusChip } from "@/components/brand/status-chip";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { listSubmissions } from "@/lib/github/queue";
import { githubClient, webhookSettings } from "@/lib/github/server";
import { recentEvents } from "@/lib/github/webhook";
import { retryEventsAction } from "./actions";

const filters = {
  pending_review: "Waiting for review",
  changes_requested: "Changes requested",
  approved: "Approved",
  closed: "Closed",
  all: "All",
};

export default async function Page({ searchParams }: PageProps<"/staff/submissions">) {
  const viewer = await requireStaff("ta");
  const params = await searchParams;
  const status = z
    .enum(["pending_review", "changes_requested", "approved", "closed", "all"])
    .catch("pending_review")
    .parse(params.status);
  const db = getDb();
  const [rows, unmatched, events] = await Promise.all([
    listSubmissions(db, status === "all" ? undefined : status),
    db.$count(s.unmatchedPrs, eq(s.unmatchedPrs.resolved, false)),
    recentEvents(db),
  ]);
  const stuck = events.filter((event) => !event.processedAt);
  const missing = [
    !githubClient() &&
      "Reviewing is off: set GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY and GITHUB_APP_INSTALLATION_ID.",
    !webhookSettings() &&
      "GitHub events are off: set GITHUB_APP_WEBHOOK_SECRET (at least 20 characters).",
  ].filter((message) => typeof message === "string");

  return (
    <AdminShell
      viewer={viewer}
      path="/submissions"
      title="Pull requests"
      actions={
        <Link href={staffHref("/submissions/unmatched")} className={buttonClass}>
          Unmatched ({unmatched})
        </Link>
      }
    >
      {missing.map((message) => (
        <p key={message} role="alert" className="mb-3 rounded-lg border border-yellow p-3">
          {message}
        </p>
      ))}
      {typeof params.retried === "string" && (
        <p role="status" className="mb-3 rounded-lg border border-green p-3 text-green">
          Retried: {Number(params.retried) || 0} worked, {Number(params.failed) || 0} failed.
        </p>
      )}

      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-bold">
          Show
          <select name="status" defaultValue={status} className={`${inputClass} mt-1`}>
            {Object.entries(filters).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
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
          <EmptyState title="Nothing here" />
        </div>
      ) : (
        <ul className="mt-5 space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}
            >
              <span className="min-w-0">
                <b className="block break-words">{row.prTitle}</b>
                <span className="block text-sm break-words text-muted">
                  {row.student ?? "Unnamed"} (GitHub: {row.prAuthor}) · {row.assignment} ·{" "}
                  {row.cohort}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                  <StatusChip status={row.status} />
                  <CiLabel ci={row.ci} />
                  <a
                    href={`${row.prUrl}/files`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-green"
                  >
                    Diff<span className="sr-only"> of {row.prTitle}</span>
                  </a>
                </span>
              </span>
              <Link href={staffHref(`/submissions/${row.id}`)} className={primaryButtonClass}>
                Review<span className="sr-only"> {row.prTitle}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-10 border-t border-border-subtle pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Recent GitHub events</h2>
          {stuck.length > 0 && (
            <form action={retryEventsAction}>
              <button type="submit" className={buttonClass}>
                Retry unprocessed events
              </button>
            </form>
          )}
        </div>
        {events.length === 0 ? (
          <p className="mt-2 text-muted">
            None received yet. If you opened a pull request, check the webhook&apos;s deliveries in
            the GitHub App&apos;s settings.
          </p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {events.map((event) => (
              <li key={event.id} className="text-muted">
                <LocalTime iso={event.createdAt.toISOString()} /> · {event.eventType} ·{" "}
                {event.processedAt ? (
                  event.outcome
                ) : event.error ? (
                  <span className="text-orange">Failed ({event.error})</span>
                ) : (
                  <span className="text-yellow">Not processed yet</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
