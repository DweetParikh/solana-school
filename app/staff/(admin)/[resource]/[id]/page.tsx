import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Editor } from "@/components/admin/editor";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, dangerButtonClass } from "@/components/admin/ui";
import { getDraft, isRecordId } from "@/lib/admin/content";
import { staffHref } from "@/lib/admin/href";
import { findResource } from "@/lib/admin/resources";
import { uploadsConfigured } from "@/lib/admin/storage";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { deleteContent, discardContentDraft, submitContent } from "../../actions";

const notices: Record<string, string> = {
  saved: "Saved. The public site now shows this, subject to its publish settings.",
  draft: "Draft saved. The public site hasn't changed.",
  discarded: "Draft discarded.",
};

/** Sensible starting values for a new record. */
const blank = { order: "1", navOrder: "10", attendanceThreshold: "75" };

export default async function Page({ params, searchParams }: PageProps<"/staff/[resource]/[id]">) {
  const viewer = await requireStaff("mentor");
  const { resource: key, id } = await params;
  const resource = findResource(key);
  const isNew = id === "new";
  if (!resource || (isNew ? !resource.canCreate : !isRecordId(resource, id))) notFound();

  const db = getDb();
  const [fields, live, draft] = await Promise.all([
    resource.fields(db),
    isNew ? null : resource.load(db, id),
    isNew ? null : getDraft(db, resource, id),
  ]);
  if (!isNew && !live) notFound();
  const { done } = await searchParams;
  const notice = typeof done === "string" ? notices[done] : undefined;
  const recordId = isNew ? null : id;

  return (
    <AdminShell
      viewer={viewer}
      path={`/${resource.key}`}
      title={isNew ? `New ${resource.singular}` : `Edit ${resource.singular}`}
      intro={resource.description}
      actions={
        <div className="flex gap-3">
          {!resource.singleton && (
            <Link href={staffHref(`/${resource.key}`)} className={buttonClass}>
              Back to list
            </Link>
          )}
          {!isNew && (
            <Link href={staffHref(`/${resource.key}/${id}/preview`)} className={buttonClass}>
              Preview
            </Link>
          )}
        </div>
      }
    >
      {notice && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {notice}
        </p>
      )}
      {draft && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-yellow p-3">
          <p className="text-yellow">
            You&apos;re editing an unpublished draft. The public site doesn&apos;t show it yet.
          </p>
          <form action={discardContentDraft.bind(null, resource.key, id)}>
            <ConfirmButton message="Discard this draft?" className={buttonClass}>
              Discard draft
            </ConfirmButton>
          </form>
        </div>
      )}
      <Editor
        // A new key resets the inputs when the underlying data changes.
        key={draft ? `draft-${draft.updatedAt.getTime()}` : JSON.stringify(live)}
        fields={fields}
        values={draft?.values ?? live ?? blank}
        action={submitContent.bind(null, resource.key, recordId)}
        uploads={uploadsConfigured()}
        drafts={Boolean(resource.drafts)}
        isNew={isNew}
      />
      {!isNew && resource.canDelete && (
        <form
          action={deleteContent.bind(null, resource.key, id)}
          className="mt-10 border-t border-border-subtle pt-5"
        >
          <ConfirmButton
            message={`Delete this ${resource.singular}? This can't be undone.`}
            className={dangerButtonClass}
          >
            Delete {resource.singular}
          </ConfirmButton>
        </form>
      )}
    </AdminShell>
  );
}
