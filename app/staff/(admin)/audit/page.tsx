import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass } from "@/components/admin/ui";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

const PAGE_SIZE = 50;

export default async function Page({ searchParams }: PageProps<"/staff/audit">) {
  const viewer = await requireStaff("mentor");
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const rows = await getDb()
    .select({ entry: s.auditLog, actor: s.users.name })
    .from(s.auditLog)
    .leftJoin(s.users, eq(s.users.id, s.auditLog.actorId))
    .orderBy(desc(s.auditLog.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset((page - 1) * PAGE_SIZE);

  return (
    <AdminShell viewer={viewer} path="/audit" title="Audit log" intro="Newest first. Times in UTC.">
      <ul className="space-y-2">
        {rows.slice(0, PAGE_SIZE).map(({ entry, actor }) => (
          <li key={entry.id} className={`${cardClass} text-sm`}>
            <p>
              <b>{entry.action}</b> · {entry.entityType}
              <span className="text-muted">
                {" "}
                · {actor ?? "system"} ·{" "}
                {entry.createdAt.toISOString().slice(0, 19).replace("T", " ")}
                {entry.ip && ` · ${entry.ip}`}
              </span>
            </p>
            {entry.entityId && (
              <p className="font-mono text-xs break-all text-muted">{entry.entityId}</p>
            )}
            {entry.diff && Object.keys(entry.diff).length > 0 && (
              <details className="mt-1">
                <summary className="cursor-pointer text-muted">Changes</summary>
                <pre className="mt-1 overflow-x-auto rounded bg-bg p-2 font-mono text-xs whitespace-pre-wrap">
                  {JSON.stringify(entry.diff, null, 2)}
                </pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex gap-3">
        {page > 1 && (
          <Link href={staffHref(`/audit?page=${page - 1}`)} className={buttonClass}>
            Newer
          </Link>
        )}
        {rows.length > PAGE_SIZE && (
          <Link href={staffHref(`/audit?page=${page + 1}`)} className={buttonClass}>
            Older
          </Link>
        )}
      </div>
    </AdminShell>
  );
}
