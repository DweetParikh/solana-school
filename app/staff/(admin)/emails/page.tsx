import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { DIRECT_BATCH, sender } from "@/lib/email/dispatch";
import { emailCounts, pendingEmailIds, recentEmails } from "@/lib/email/outbox";
import { jobsConfigured } from "@/lib/jobs/inngest";
import { sendPendingEmailsAction } from "../actions";

const modes = {
  resend: "Emails are sent through Resend.",
  terminal:
    "Resend isn't set up, so nothing is really sent: each email is printed in the terminal running the site.",
  none: "Email isn't set up on this server. Add RESEND_API_KEY and EMAIL_FROM.",
};

export default async function Page({ searchParams }: PageProps<"/staff/emails">) {
  const viewer = await requireStaff("mentor");
  const db = getDb();
  const [counts, recent, pending] = await Promise.all([
    emailCounts(db),
    recentEmails(db),
    pendingEmailIds(db, 1000),
  ]);
  const { started } = await searchParams;
  const mode = sender().kind;

  return (
    <AdminShell
      viewer={viewer}
      path="/emails"
      title="Emails"
      intro="The newest 100. Times in UTC."
      actions={
        <a href={staffHref("/emails")} className={buttonClass}>
          Refresh
        </a>
      }
    >
      <p className={`${cardClass} ${mode === "resend" ? "" : "border-yellow! text-yellow"}`}>
        {modes[mode]}
      </p>
      {typeof started === "string" && (
        <p role="status" className="mt-4 rounded-lg border border-green p-3 text-green">
          Sending {Number(started)} now. Press Refresh in a moment.
        </p>
      )}

      <ul className="mt-4 flex flex-wrap gap-3">
        {Object.entries(counts).map(([status, count]) => (
          <li key={status} className={cardClass}>
            <b>{count}</b> {status}
          </li>
        ))}
      </ul>

      {pending.length > 0 && (
        <form action={sendPendingEmailsAction} className="mt-4">
          <button type="submit" className={primaryButtonClass}>
            Send waiting and failed emails ({pending.length})
          </button>
          {!jobsConfigured && pending.length > DIRECT_BATCH && (
            <p className="mt-1 text-sm text-muted">
              Without Inngest this sends {DIRECT_BATCH} at a time.
            </p>
          )}
        </form>
      )}

      {recent.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No emails yet" />
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border-subtle">
          {recent.map((email) => (
            <li key={email.id} className="py-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="break-all">
                  <b>{email.template}</b> → {email.to}
                </span>
                <span className="text-muted">
                  {email.status} · {email.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </span>
              </div>
              {email.error && <p className="break-words text-orange">{email.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
