import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { ClassPicker } from "@/components/dashboard/class-picker";
import { MemberForm } from "@/components/dashboard/member-form";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { classmates, myProject } from "@/lib/community/community";
import { projectFields } from "@/lib/community/forms";
import { studentPlaces } from "@/lib/coursework/places";
import { getDb } from "@/lib/db/client";
import { leaveProjectAction, saveProjectAction } from "../actions";

export const metadata: Metadata = { title: "Demo Day project", robots: { index: false } };

const notices: Record<string, string> = {
  draft: "Draft saved. Staff won't publish it until you submit it.",
  submitted: "Submitted. A mentor will publish it to the showcase.",
  left: "You've left the project.",
};

const statuses = {
  draft: "Draft. It isn't submitted yet.",
  submitted: "Submitted and waiting to be published. You can still edit it.",
  published: "Published.",
};

async function Demo({ searchParams }: Pick<PageProps<"/dashboard/demo">, "searchParams">) {
  const viewer = await requireViewer("/dashboard/demo");
  const db = getDb();
  const places = await studentPlaces(db, viewer.id);
  const { class: requested, done, error } = await searchParams;
  const place = places.find((item) => item.slug === requested) ?? places[0];
  const [project, others] = place
    ? await Promise.all([
        myProject(db, viewer.id, place.cohortId),
        classmates(db, viewer.id, place.cohortId),
      ])
    : [null, []];
  const notice = typeof done === "string" ? notices[done] : undefined;
  const teammateIds = (project?.members ?? []).flatMap((m) =>
    m.userId && m.userId !== viewer.id ? [m.userId] : [],
  );

  return (
    <>
      <h1 className="text-4xl font-bold">Demo Day project</h1>
      {!place ? (
        <div className="mt-8">
          <EmptyState title="Students only">
            You can submit a project once you have a place in a class.
          </EmptyState>
        </div>
      ) : (
        <>
          <p className="mt-2 text-muted">One project per team for {place.name}.</p>
          <ClassPicker basePath="/dashboard/demo" classes={places} selected={place.slug} />
          {notice && (
            <p role="status" className="mt-5 rounded-xl border border-green p-3 text-green">
              {notice}
            </p>
          )}
          {typeof error === "string" && (
            <p role="alert" className="mt-5 rounded-xl border border-orange p-3 text-orange">
              {error}
            </p>
          )}
          {project && (
            <div className="mt-5 rounded-xl border border-purple bg-purple/10 p-4">
              <p>{statuses[project.status]}</p>
              <p className="mt-1 text-sm text-muted">
                Team: {project.members.map((m) => m.displayName).join(", ")}
              </p>
            </div>
          )}

          {project?.status === "published" ? (
            <p className="mt-5">
              {/* Only a finished class has a gallery on its page. */}
              {place.cohortStatus === "completed" ? (
                <Link href={`/class/${place.slug}`} className="font-bold text-green underline">
                  See the showcase →
                </Link>
              ) : (
                <span>It joins the class showcase once the class is marked completed.</span>
              )}
              <span className="mt-2 block text-muted">Ask a mentor if it needs changing.</span>
            </p>
          ) : (
            <>
              <div className="mt-6">
                <MemberForm
                  key={`${place.cohortId}:${project?.updatedAt.toISOString() ?? "new"}`}
                  fields={projectFields(
                    others.map((mate) => ({
                      value: mate.userId,
                      label: mate.name || "Unnamed builder",
                    })),
                  )}
                  values={{
                    title: project?.title ?? "",
                    tagline: project?.tagline ?? "",
                    description: project?.description ?? "",
                    videoUrl: project?.videoUrl ?? "",
                    githubUrl: project?.githubUrl ?? "",
                    liveUrl: project?.liveUrl ?? "",
                    teammateIds,
                  }}
                  action={saveProjectAction.bind(null, place.cohortId)}
                  buttons={[
                    {
                      label: project?.status === "submitted" ? "Save changes" : "Submit project",
                      intent: "submit",
                    },
                    {
                      label: project?.status === "submitted" ? "Withdraw to draft" : "Save draft",
                      intent: "draft",
                    },
                  ]}
                />
              </div>
              {teammateIds.length > 0 && (
                <form
                  action={leaveProjectAction.bind(null, place.cohortId)}
                  className="mt-8 border-t border-border-subtle pt-5"
                >
                  <button type="submit" className="cursor-pointer text-sm underline">
                    Leave this project
                  </button>
                </form>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard/demo">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Demo searchParams={searchParams} />
    </Suspense>
  );
}
