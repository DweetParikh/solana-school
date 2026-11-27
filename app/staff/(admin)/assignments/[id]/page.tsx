import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Editor } from "@/components/admin/editor";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, dangerButtonClass } from "@/components/admin/ui";
import { staffHref } from "@/lib/admin/href";
import { assignments } from "@/lib/admin/resources/assignments";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { githubClient } from "@/lib/github/server";
import { deleteAssignmentAction, saveAssignmentAction } from "../actions";

const blank = { dueTimezone: "UTC", points: "10", required: true };

/** Tells staff early if the App can't see the repository, before a student finds out. */
async function RepoAccess({ repo }: { repo: string }) {
  const github = githubClient();
  if (!github) {
    return <p className="text-sm text-yellow">The GitHub App isn&apos;t set up yet.</p>;
  }
  return (await github.canAccess(repo)) ? (
    <p className="text-sm text-green">✓ The GitHub App can reach {repo}.</p>
  ) : (
    <p className="text-sm text-orange">
      The GitHub App can&apos;t reach {repo}. Check the name, that the App is installed on it, and
      the App&apos;s settings in .env.local.
    </p>
  );
}

export default async function Page({ params, searchParams }: PageProps<"/staff/assignments/[id]">) {
  const viewer = await requireStaff("ta");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [fields, live] = await Promise.all([
    assignments.fields(db),
    isNew ? null : assignments.load(db, id),
  ]);
  if (!isNew && !live) notFound();
  const { done, error } = await searchParams;
  const repo = String(live?.repoFullName ?? "");

  return (
    <AdminShell
      viewer={viewer}
      path="/assignments"
      title={isNew ? "New assignment" : "Edit assignment"}
      intro={assignments.description}
      actions={
        <Link href={staffHref("/assignments")} className={buttonClass}>
          Back to list
        </Link>
      }
    >
      {done === "saved" && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          Saved.
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      {repo && (
        <div className="mb-4">
          <RepoAccess repo={repo} />
        </div>
      )}
      <Editor
        key={JSON.stringify(live)}
        fields={fields}
        values={live ?? blank}
        action={saveAssignmentAction.bind(null, isNew ? null : id)}
        uploads={false}
        drafts={false}
        preview={false}
        isNew={isNew}
      />
      {!isNew && (
        <form
          action={deleteAssignmentAction.bind(null, id)}
          className="mt-10 border-t border-border-subtle pt-5"
        >
          <ConfirmButton
            message="Delete this assignment? This can't be undone."
            className={dangerButtonClass}
          >
            Delete assignment
          </ConfirmButton>
        </form>
      )}
    </AdminShell>
  );
}
