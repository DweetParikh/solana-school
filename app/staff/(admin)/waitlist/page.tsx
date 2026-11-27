import { AdminShell } from "@/components/admin/shell";
import { cardClass, primaryButtonClass } from "@/components/admin/ui";
import { staffHref } from "@/lib/admin/href";
import { listWaitlist } from "@/lib/admin/waitlist-export";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";

export default async function Page() {
  const viewer = await requireStaff("mentor");
  const rows = await listWaitlist(getDb());

  return (
    <AdminShell
      viewer={viewer}
      path="/waitlist"
      title="Waitlist"
      intro="Addresses aren't confirmed yet: confirmation and announcement emails arrive in phase 7."
      actions={
        // A plain link: this downloads a file rather than opening a page.
        <a href={staffHref("/waitlist/export")} className={primaryButtonClass} download>
          Export CSV
        </a>
      }
    >
      <p className={cardClass}>
        <b>{rows.length}</b> {rows.length === 1 ? "signup" : "signups"}
      </p>
      <ul className="mt-4 divide-y divide-border-subtle">
        {rows.slice(0, 200).map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span className="break-all">{row.email}</span>
            <span className="text-muted">
              {row.cohort ?? "No class"} · {row.createdAt.toISOString().slice(0, 10)}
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
