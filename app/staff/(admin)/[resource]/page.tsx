import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/shell";
import { cardClass, primaryButtonClass } from "@/components/admin/ui";
import { EmptyState } from "@/components/brand/empty-state";
import { staffHref } from "@/lib/admin/href";
import { findResource } from "@/lib/admin/resources";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";

export default async function Page({ params, searchParams }: PageProps<"/staff/[resource]">) {
  // Authorise before anything else, so unknown and forbidden URLs look the same.
  const viewer = await requireStaff("mentor");
  const resource = findResource((await params).resource);
  if (!resource) notFound();
  if (resource.singleton) redirect(staffHref(`/${resource.key}/main`));

  const items = await resource.list(getDb());
  const { done } = await searchParams;

  return (
    <AdminShell
      viewer={viewer}
      path={`/${resource.key}`}
      title={resource.title}
      intro={resource.description}
      actions={
        resource.canCreate && (
          <Link href={staffHref(`/${resource.key}/new`)} className={primaryButtonClass}>
            New {resource.singular}
          </Link>
        )
      }
    >
      {done === "deleted" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Deleted.
        </p>
      )}
      {items.length === 0 ? (
        <EmptyState title="Nothing here yet" />
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={staffHref(`/${resource.key}/${item.id}`)}
                className={`${cardClass} flex items-center justify-between gap-4 hover:border-green`}
              >
                <span className="min-w-0">
                  <b className="block truncate">{item.title}</b>
                  {item.subtitle && (
                    <span className="block truncate text-sm text-muted">{item.subtitle}</span>
                  )}
                </span>
                {item.status && (
                  <span className="shrink-0 rounded-full border border-line px-3 py-0.5 font-mono text-xs uppercase">
                    {item.status.replaceAll("_", " ")}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
