import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { DueDate } from "@/components/assignments/due-date";
import { FeedbackList } from "@/components/assignments/feedback-list";
import { ProgressSteps } from "@/components/brand/progress-steps";
import { StatusChip } from "@/components/brand/status-chip";
import { Markdown } from "@/components/site/markdown";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { getAssignmentFor } from "@/lib/coursework/assignments";
import { getDb } from "@/lib/db/client";
import { repoUrl, templateUrl } from "@/lib/github/repo";

export const metadata: Metadata = { title: "Assignment", robots: { index: false } };

const next = {
  pending_review: "A reviewer will look at it. New commits you push are included automatically.",
  changes_requested:
    "Read the feedback below, then push new commits to the same pull request. It goes back into review.",
  approved: "Done. This one counts towards your certificate.",
  closed: "That pull request was closed. Reopen it, or open a new one.",
};

const button =
  "inline-block rounded-full border-2 border-line px-4 py-2 text-sm font-bold hover:border-green";
const external = { target: "_blank", rel: "noopener noreferrer" };

async function Assignment({ params }: Pick<PageProps<"/dashboard/assignments/[id]">, "params">) {
  const { id } = await params;
  const viewer = await requireViewer(`/dashboard/assignments/${encodeURIComponent(id)}`);
  const assignment = z.uuid().safeParse(id).success
    ? await getAssignmentFor(getDb(), viewer.id, id)
    : null;
  if (!assignment) notFound();
  const { repo, templateRepo, slug, submissionStatus: status } = assignment;
  const github = viewer.accounts.find((a) => a.provider === "github");

  return (
    <>
      <p>
        <Link href="/dashboard/assignments" className="text-sm underline hover:text-green">
          ← All assignments
        </Link>
      </p>
      <h1 className="mt-3 text-4xl font-bold">{assignment.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
        <StatusChip status={status ?? "not_submitted"} />
        <span>
          {assignment.cohort} · <DueDate dueAt={assignment.dueAt} now={new Date()} />
        </span>
        <span>
          · {assignment.required ? "Required" : "Optional"}
          {assignment.points > 0 && ` · ${assignment.points} points`}
        </span>
      </div>

      {status && assignment.prNumber && repo && (
        <section className="mt-6 rounded-2xl border border-purple bg-purple/10 p-5">
          <h2 className="font-bold">
            Your pull request:{" "}
            <a href={assignment.prUrl!} {...external} className="underline hover:text-green">
              #{assignment.prNumber} {assignment.prTitle}
            </a>
          </h2>
          <p className="mt-1 text-muted">
            {status === "pending_review" && assignment.mergedAt
              ? "It's merged, and waiting for a reviewer to approve it."
              : next[status]}
          </p>
        </section>
      )}

      {assignment.feedback.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-2xl font-bold">Feedback</h2>
          <FeedbackList feedback={assignment.feedback} />
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-2xl font-bold">The brief</h2>
        {assignment.brief ? (
          <Markdown>{assignment.brief}</Markdown>
        ) : (
          <p className="text-muted">No brief yet.</p>
        )}
        {templateRepo && (
          <p className="mt-5 flex flex-wrap gap-3">
            <a href={repoUrl(templateRepo)} {...external} className={button}>
              See the starter code
            </a>
            <a href={templateUrl(templateRepo)} {...external} className={button}>
              Create my repo
            </a>
          </p>
        )}
      </section>

      {repo && status !== "approved" && (
        <section className="mt-10">
          <h2 className="mb-3 text-2xl font-bold">How to submit</h2>
          {!github && (
            <p className="mb-4 rounded-xl border border-orange p-3 text-orange">
              <Link href="/settings/accounts" className="font-bold underline">
                Connect GitHub
              </Link>{" "}
              first, so your pull request is matched to you.
            </p>
          )}
          <ProgressSteps
            title="Hand it in with a pull request"
            meta="4 steps"
            steps={[
              { label: "Fork the assignment repository", detail: repo },
              { label: `Create a branch named ${slug}` },
              { label: "Commit your work and push the branch to your fork" },
              {
                label: "Open a pull request into the assignment repository",
                detail: github?.username
                  ? `Use your connected GitHub account (${github.username}).`
                  : "Use the GitHub account you connect here.",
              },
            ]}
          />
          <p className="mt-4 flex flex-wrap gap-3">
            <a href={repoUrl(repo)} {...external} className={button}>
              Open the assignment repository
            </a>
            <a href={`${repoUrl(repo)}/pulls`} {...external} className={button}>
              Its pull requests
            </a>
          </p>
          <p className="mt-3 text-sm text-muted">
            It shows up here shortly after you open it. If it doesn&apos;t, ask a teaching
            assistant.
          </p>
        </section>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/assignments/[id]">) {
  return (
    <div className="wrap max-w-3xl! pt-14">
      <Suspense fallback={<PageLoading />}>
        <Assignment params={params} />
      </Suspense>
    </div>
  );
}
