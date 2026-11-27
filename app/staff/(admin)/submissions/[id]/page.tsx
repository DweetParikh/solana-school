import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { FeedbackList } from "@/components/assignments/feedback-list";
import { CiLabel } from "@/components/admin/ci-label";
import { ReviewForm } from "@/components/admin/review-form";
import { AdminShell } from "@/components/admin/shell";
import { buttonClass, cardClass } from "@/components/admin/ui";
import { StatusChip } from "@/components/brand/status-chip";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { getSubmission } from "@/lib/github/queue";
import { githubClient } from "@/lib/github/server";
import { isReviewable } from "@/lib/github/submissions";
import { refreshSubmissionAction, reviewSubmissionAction } from "../actions";

const notices: Record<string, string> = {
  approve: "Approved on GitHub. The student can see it now and is being emailed.",
  changes: "Changes requested on GitHub. The student can see it now and is being emailed.",
  refreshed: "Up to date with GitHub.",
};

export default async function Page({ params, searchParams }: PageProps<"/staff/submissions/[id]">) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().safeParse((await params).id).data;
  const submission = id ? await getSubmission(getDb(), id) : null;
  if (!submission) notFound();
  const { done, error, warning } = await searchParams;
  const notice = typeof done === "string" ? notices[done] : undefined;
  const github = githubClient();
  // Asked live when possible; otherwise what the webhooks have reported.
  const ci = (await github?.checks(submission.repo, submission.headSha).catch(() => null)) ?? null;
  const reviewable = isReviewable(submission);
  const ownWork = submission.userId === viewer.id && viewer.staffRole !== "mentor";
  const external = { target: "_blank", rel: "noopener noreferrer" };

  return (
    <AdminShell
      viewer={viewer}
      path="/submissions"
      title="Review"
      intro={`${submission.assignment} · ${submission.cohort}`}
      actions={
        <Link href={staffHref("/submissions")} className={buttonClass}>
          Back to queue
        </Link>
      }
    >
      {notice && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {notice}
        </p>
      )}
      {typeof warning === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-yellow p-3 text-yellow">
          {warning}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}

      <div className={cardClass}>
        <h2 className="text-xl font-bold break-words">
          #{submission.prNumber} {submission.prTitle}
        </h2>
        <p className="mt-1 text-sm break-words text-muted">
          {submission.student ?? "Unnamed"} (GitHub: {submission.prAuthor}) · {submission.repo} ·
          commit <code>{submission.headSha.slice(0, 7)}</code>
          {submission.mergedAt && " · merged"}
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <StatusChip status={submission.status} />
          <CiLabel ci={ci ?? submission.ci} />
          <a
            href={`${submission.prUrl}/files`}
            {...external}
            className="underline hover:text-green"
          >
            View the diff
          </a>
          <a href={submission.prUrl} {...external} className="underline hover:text-green">
            Open on GitHub
          </a>
        </p>
        <form action={refreshSubmissionAction.bind(null, submission.id)} className="mt-3">
          <button type="submit" className={buttonClass} disabled={!github}>
            Refresh from GitHub
          </button>
        </form>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">Your review</h2>
        {!reviewable ? (
          <p className="text-muted">This submission isn&apos;t waiting for a review.</p>
        ) : !github ? (
          <p className="text-yellow">The GitHub App isn&apos;t set up yet. See the README.</p>
        ) : ownWork ? (
          <p className="text-muted">Ask another reviewer to look at your own work.</p>
        ) : (
          <ReviewForm
            // A new commit gets a fresh form.
            key={submission.headSha}
            action={reviewSubmissionAction.bind(null, submission.id, submission.headSha)}
            canRequestChanges={!submission.mergedAt}
            canMerge={!submission.mergedAt}
          />
        )}
      </section>

      {submission.feedback.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold">History</h2>
          <FeedbackList feedback={submission.feedback} />
        </section>
      )}
    </AdminShell>
  );
}
