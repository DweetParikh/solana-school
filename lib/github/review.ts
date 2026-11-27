/**
 * Approve and Request changes from the staff area: GitHub first, then the site. Callers
 * must already have checked the reviewer's staff role.
 */
import { eq } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import type { GitHubClient } from "./client";
import {
  applyPullRequest,
  isReviewable,
  markApproved,
  markChangesRequested,
  type Submission,
} from "./submissions";

export class SubmissionError extends Error {}

export const APPROVED_LABEL = "approved";
const MAX_COMMENT = 5000;

export type Reviewer = { id: string; staffRole: "ta" | "mentor" | null };

type Request = {
  submissionId: string;
  /** The commit the reviewer was looking at. */
  expectedSha: string;
  comment: string;
  reviewer: Reviewer;
  now?: Date;
};

const STALE = "New commits arrived since you opened this page. Reload and look again.";
const TAKEN = "This submission changed while you were reviewing. Reload and check it.";

async function prepare(db: Db, github: GitHubClient, request: Request) {
  if (request.comment.length > MAX_COMMENT) {
    throw new SubmissionError(`Keep the comment under ${MAX_COMMENT} characters.`);
  }
  const [submission] = await db
    .select()
    .from(s.submissions)
    .where(eq(s.submissions.id, request.submissionId));
  if (!submission) throw new SubmissionError("That submission doesn't exist.");
  if (!isReviewable(submission)) {
    throw new SubmissionError("This submission isn't waiting for a review.");
  }
  if (submission.userId === request.reviewer.id && request.reviewer.staffRole !== "mentor") {
    throw new SubmissionError("Ask another reviewer to look at your own work.");
  }
  if (submission.headSha !== request.expectedSha) throw new SubmissionError(STALE);

  // Webhooks can be late, so GitHub is asked what's there right now.
  const live = await github.getPull(submission.repoFullName, submission.prNumber);
  if (live.headSha !== request.expectedSha) throw new SubmissionError(STALE);
  if (live.state === "closed" && !live.merged) {
    throw new SubmissionError("This pull request was closed on GitHub without merging.");
  }
  return { submission, live };
}

/** Records the verdict, unless the submission changed while GitHub was being called. */
function record(
  db: Db,
  before: Submission,
  apply: (tx: Db, current: Submission) => Promise<string[]>,
) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(s.submissions)
      .where(eq(s.submissions.id, before.id))
      .for("update");
    if (!current || !isReviewable(current) || current.headSha !== before.headSha) {
      throw new SubmissionError(TAKEN);
    }
    return apply(tx, current);
  });
}

export async function approveSubmission(
  db: Db,
  github: GitHubClient,
  request: Request & { merge: boolean },
) {
  const { reviewer, merge, now = new Date() } = request;
  const comment = request.comment.trim();
  const { submission, live } = await prepare(db, github, request);
  const { repoFullName: repo, prNumber: number, headSha } = submission;

  const review = await github.createReview(repo, number, {
    event: "APPROVE",
    body: comment || undefined,
    commitId: headSha,
  });
  const emailIds = await record(db, submission, (tx, current) =>
    markApproved(tx, current, {
      reviewerId: reviewer.id,
      body: comment,
      githubReviewId: review.id,
      now,
    }),
  );

  // The approval stands even if these fail; the reviewer is told what to do by hand.
  const warnings: string[] = [];
  try {
    await github.addLabel(repo, number, APPROVED_LABEL);
  } catch (error) {
    warnings.push(`The "${APPROVED_LABEL}" label wasn't added. ${(error as Error).message}`);
  }
  if (merge && !live.merged) {
    try {
      await github.merge(repo, number, headSha);
      await db
        .update(s.submissions)
        .set({ mergedAt: now })
        .where(eq(s.submissions.id, submission.id));
    } catch (error) {
      warnings.push(`It wasn't merged. ${(error as Error).message}`);
    }
  }
  return { emailIds, warnings };
}

export async function requestChanges(db: Db, github: GitHubClient, request: Request) {
  const { reviewer, now = new Date() } = request;
  const comment = request.comment.trim();
  if (!comment) throw new SubmissionError("Say what needs to change.");
  const { submission, live } = await prepare(db, github, request);
  if (live.merged) {
    throw new SubmissionError("This pull request is already merged, so it can't be changed.");
  }

  const review = await github.createReview(submission.repoFullName, submission.prNumber, {
    event: "REQUEST_CHANGES",
    body: comment,
    commitId: submission.headSha,
  });
  const emailIds = await record(db, submission, (tx, current) =>
    markChangesRequested(tx, current, {
      reviewerId: reviewer.id,
      body: comment,
      githubReviewId: review.id,
      now,
    }),
  );
  return { emailIds, warnings: [] as string[] };
}

/** Catches up with GitHub when a webhook was late or never arrived. */
export async function refreshSubmission(db: Db, github: GitHubClient, submissionId: string) {
  const [submission] = await db
    .select()
    .from(s.submissions)
    .where(eq(s.submissions.id, submissionId));
  if (!submission) throw new SubmissionError("That submission doesn't exist.");
  const live = await github.getPull(submission.repoFullName, submission.prNumber);
  await db.transaction((tx) =>
    applyPullRequest(
      tx,
      {
        repo: submission.repoFullName,
        number: submission.prNumber,
        title: live.title,
        headSha: live.headSha,
        state: live.state,
        merged: live.merged,
        updatedAt: live.updatedAt,
        authorLogin: submission.prAuthor,
        // Only used to match a new pull request; this one is already a submission.
        authorId: "",
        branch: "",
        labels: [],
      },
      "synchronize",
    ),
  );
}
