import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Editor } from "@/components/admin/editor";
import { MaterialsPanel } from "@/components/admin/materials-panel";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, dangerButtonClass } from "@/components/admin/ui";
import { staffHref } from "@/lib/admin/href";
import { classSessions } from "@/lib/admin/resources/sessions";
import { uploadsConfigured } from "@/lib/admin/storage";
import { requireStaff } from "@/lib/auth/require-staff";
import { listMaterials } from "@/lib/coursework/materials";
import { getDb } from "@/lib/db/client";
import { deleteSessionAction, saveSessionAction } from "../actions";

const blank = { week: "1", durationMin: "90", timezone: "UTC" };
const materialNotices: Record<string, string> = {
  added: "Material added.",
  published: "Students can see it now.",
  hidden: "Hidden from students.",
  deleted: "Material deleted.",
};

export default async function Page({ params, searchParams }: PageProps<"/staff/sessions/[id]">) {
  const viewer = await requireStaff("ta");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [fields, live] = await Promise.all([
    classSessions.fields(db),
    isNew ? null : classSessions.load(db, id),
  ]);
  if (!isNew && !live) notFound();
  const { done, error, material } = await searchParams;
  const materials = isNew ? [] : await listMaterials(db, id);

  return (
    <AdminShell
      viewer={viewer}
      path="/sessions"
      title={isNew ? "New session" : "Edit session"}
      intro={classSessions.description}
      actions={
        <div className="flex gap-3">
          <Link href={staffHref("/sessions")} className={buttonClass}>
            Back to list
          </Link>
          {!isNew && (
            <Link href={staffHref(`/sessions/${id}/attendance`)} className={buttonClass}>
              Attendance
            </Link>
          )}
        </div>
      }
    >
      {done === "saved" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Saved. The schedule now shows this.
        </p>
      )}
      {typeof material === "string" && Object.hasOwn(materialNotices, material) && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {materialNotices[material]}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      <Editor
        key={JSON.stringify(live)}
        fields={fields}
        values={live ?? blank}
        action={saveSessionAction.bind(null, isNew ? null : id)}
        uploads={false}
        drafts={false}
        preview={false}
        isNew={isNew}
      />
      {!isNew && (
        <MaterialsPanel sessionId={id} materials={materials} uploads={uploadsConfigured()} />
      )}
      {!isNew && (
        <form
          action={deleteSessionAction.bind(null, id)}
          className="mt-10 border-t border-border-subtle pt-5"
        >
          <ConfirmButton
            message="Delete this session? This can't be undone."
            className={dangerButtonClass}
          >
            Delete session
          </ConfirmButton>
        </form>
      )}
    </AdminShell>
  );
}
