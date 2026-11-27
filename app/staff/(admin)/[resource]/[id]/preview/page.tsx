import Link from "next/link";
import { notFound } from "next/navigation";
import { Preview } from "@/components/admin/preview";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, primaryButtonClass } from "@/components/admin/ui";
import { getDraft, isRecordId, validate } from "@/lib/admin/content";
import { staffHref } from "@/lib/admin/href";
import { findResource } from "@/lib/admin/resources";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { publishDraft } from "../../../actions";

export default async function Page({
  params,
  searchParams,
}: PageProps<"/staff/[resource]/[id]/preview">) {
  const viewer = await requireStaff("mentor");
  const { resource: key, id } = await params;
  const resource = findResource(key);
  if (!resource || !isRecordId(resource, id)) notFound();

  const db = getDb();
  const draft = await getDraft(db, resource, id);
  const values = draft?.values ?? (await resource.load(db, id));
  if (!values) notFound();
  const checked = await validate(db, resource, values);

  const { error } = await searchParams;

  return (
    <AdminShell
      viewer={viewer}
      path={`/${resource.key}`}
      title="Preview"
      intro={
        draft
          ? "This draft isn't public yet."
          : "This is the saved version. Whether visitors see it depends on its publish settings."
      }
      actions={
        <div className="flex gap-3">
          <Link href={staffHref(`/${resource.key}/${id}`)} className={buttonClass}>
            Back to editing
          </Link>
          {draft && checked.ok && (
            <form action={publishDraft.bind(null, resource.key, id)}>
              <button type="submit" className={primaryButtonClass}>
                Publish
              </button>
            </form>
          )}
        </div>
      }
    >
      {typeof error === "string" && (
        <p role="alert" className="mb-4 text-orange">
          {error.slice(0, 200)}
        </p>
      )}
      {checked.ok ? (
        // `inert`: links and forms in a preview must not do anything.
        <div inert className="overflow-hidden rounded-xl border-2 border-dashed border-purple">
          <Preview resourceKey={resource.key} data={checked.data} />
        </div>
      ) : (
        <p role="alert" className="text-orange">
          This can&apos;t be previewed until its errors are fixed:{" "}
          {Object.values(checked.errors).join(" ")}
        </p>
      )}
    </AdminShell>
  );
}
