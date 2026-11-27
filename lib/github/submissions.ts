/**
 * What GitHub events and staff reviews do to submissions. Every function here expects to
 * run inside a transaction, and returns emails to send once it has committed.
 */
import { and, asc, eq, isNotNull, ne, or } from "drizzle-orm";
import { audit } from "../admin/audit";
import { getViewer } from "../auth/roles";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { enqueueEmails } from "../email/outbox";
import type { PullInfo, readCheckSuite, ReviewInfo } from "./events";
import { matchPull, userByGithubId, type UnmatchedReason } from "./match-pr";
import { pullUrl } from "./repo";

export type Submission = typeof s.submissions.$inferSelect;

export type Applied = { outcome: string; emailIds: string[] };
const done = (outcome: string, emailIds: string[] = []): Applied => ({ outcome, emailIds });

/** Waiting for work or a decision. */
export const isReviewable = (submission: Pick<Submission, "status">) =>
  submission.status === "pending_review" || submission.status === "changes_requested";

/** "closed" means abandoned. Work merged before anyone approved it still needs a review. */
const statusFromGitHub = (pull: Pick<PullInfo, "state" | "merged">) => {
  if (pull.merged) return "pending_review" as const;
  return pull.state === "closed" ? ("closed" as const) : null;
};

async function notify(
  db: Db,
  submission: Submission,
  template: "assignment-approved" | "changes-requested",
  dedupeKey: string,
) {
  const [row] = await db
    .select({
      name: s.users.name,
      email: s.users.email,
      assignmentTitle: s.assignments.title,
      cohortId: s.assignments.cohortId,
    })
    .from(s.users)
    .innerJoin(s.assignments, eq(s.assignments.id, submission.assignmentId))
    .where(eq(s.users.id, submission.userId));
  if (!row) return [];
  // GitHub and wallet sign-ins have no email, but the application form asked for one.
  let to = row.email;
  if (!to) {
    const [application] = await db
      .select({ answers: s.applications.answers })
      .from(s.applications)
      .where(
        and(
          eq(s.applications.userId, submission.userId),
          eq(s.applications.cohortId, row.cohortId),
        ),
      );
    const email = application?.answers.email;
    to = typeof email === "string" ? email : null;
  }
  if (!to) return [];
  return enqueueEmails(db, [
    {
      dedupeKey,
      to,
      template,
      props: {
        name: row.name || "builder",
        assignmentTitle: row.assignmentTitle,
        assignmentId: submission.assignmentId,
      },
    },
  ]);
}

type Verdict = {
  reviewerId: string;
  body: string;
  githubReviewId: string;
  now: Date;
};

const saveFeedback = (
  db: Db,
  submissionId: string,
  kind: "approved" | "changes_requested" | "comment",
  { reviewerId, body, githubReviewId }: Verdict,
) =>
  db
    .insert(s.submissionFeedback)
    .values({ submissionId, authorId: reviewerId, kind, body, githubReviewId });

/** Approves, mirrors the feedback and awards the points, which can only happen once. */
export async function markApproved(db: Db, submission: Submission, verdict: Verdict) {
  await db
    .update(s.submissions)
    .set({ status: "approved", reviewedBy: verdict.reviewerId, reviewedAt: verdict.now })
    .where(eq(s.submissions.id, submission.id));
  await saveFeedback(db, submission.id, "approved", verdict);

  const [assignment] = await db
    .select()
    .from(s.assignments)
    .where(eq(s.assignments.id, submission.assignmentId));
  if (assignment && assignment.points > 0) {
    await db
      .insert(s.pointsLedger)
      .values({
        userId: submission.userId,
        cohortId: assignment.cohortId,
        amount: assignment.points,
        reason: `Assignment approved: ${assignment.title}`,
        // Keyed to the assignment, so a second pull request can't earn them again.
        refType: "assignment",
        refId: assignment.id,
      })
      .onConflictDoNothing();
  }
  await audit(db, {
    actorId: verdict.reviewerId,
    action: "submission.approve",
    entityType: "submission",
    entityId: submission.id,
    diff: { status: { from: submission.status, to: "approved" } },
  });
  return notify(db, submission, "assignment-approved", `assignment-approved:${submission.id}`);
}

export async function markChangesRequested(db: Db, submission: Submission, verdict: Verdict) {
  await db
    .update(s.submissions)
    .set({ status: "changes_requested", reviewedBy: verdict.reviewerId, reviewedAt: verdict.now })
    .where(eq(s.submissions.id, submission.id));
  await saveFeedback(db, submission.id, "changes_requested", verdict);
  await audit(db, {
    actorId: verdict.reviewerId,
    action: "submission.request_changes",
    entityType: "submission",
    entityId: submission.id,
    diff: { status: { from: submission.status, to: "changes_requested" } },
  });
  return notify(db, submission, "changes-requested", `changes-requested:${verdict.githubReviewId}`);
}

const byPull = (repo: string, number: number) =>
  and(eq(s.submissions.repoFullName, repo), eq(s.submissions.prNumber, number));

export async function findByPull(db: Db, repo: string, number: number) {
  const [row] = await db.select().from(s.submissions).where(byPull(repo, number)).for("update");
  return row;
}

const unmatchedByPull = (repo: string, number: number) =>
  and(eq(s.unmatchedPrs.repoFullName, repo), eq(s.unmatchedPrs.prNumber, number));

const resolveUnmatched = (db: Db, pull: Pick<PullInfo, "repo" | "number">) =>
  db.update(s.unmatchedPrs).set({ resolved: true }).where(unmatchedByPull(pull.repo, pull.number));

/** A dismissed entry stays dismissed; only its details are refreshed. */
async function queueUnmatched(db: Db, pull: PullInfo, reason: UnmatchedReason) {
  const payloadSummary = { ...pull, updatedAt: pull.updatedAt.toISOString(), reason };
  await db
    .insert(s.unmatchedPrs)
    .values({ repoFullName: pull.repo, prNumber: pull.number, payloadSummary })
    .onConflictDoUpdate({
      target: [s.unmatchedPrs.repoFullName, s.unmatchedPrs.prNumber],
      set: { payloadSummary, updatedAt: new Date() },
    });
}

/** The columns that describe the pull request itself. */
export const pullColumns = (pull: PullInfo) => ({
  repoFullName: pull.repo,
  prNumber: pull.number,
  prUrl: pullUrl(pull.repo, pull.number),
  prTitle: pull.title,
  prAuthor: pull.authorLogin,
  prUpdatedAt: pull.updatedAt,
  headSha: pull.headSha,
  mergedAt: pull.merged ? pull.updatedAt : null,
});

/** Starts a submission, or reuses a closed one. Null if the student's slot is taken. */
export async function attachPull(db: Db, assignmentId: string, userId: string, pull: PullInfo) {
  const values = {
    ...pullColumns(pull),
    status: statusFromGitHub(pull) ?? ("pending_review" as const),
    reviewedBy: null,
    reviewedAt: null,
    ciSuites: {},
  };
  const [row] = await db
    .insert(s.submissions)
    .values({ assignmentId, userId, ...values })
    .onConflictDoUpdate({
      target: [s.submissions.assignmentId, s.submissions.userId],
      set: values,
      // Only an attempt that can't take more commits is replaced, never an approved one.
      setWhere: and(
        ne(s.submissions.status, "approved"),
        or(eq(s.submissions.status, "closed"), isNotNull(s.submissions.mergedAt)),
      ),
    })
    .returning({ id: s.submissions.id });
  return row?.id ?? null;
}

async function updateSubmission(
  db: Db,
  current: Submission,
  pull: PullInfo,
  action: string,
): Promise<Applied> {
  // Deliveries can arrive out of order.
  if (pull.updatedAt < current.prUpdatedAt) return done("Older than what's saved, so skipped");
  await resolveUnmatched(db, pull);

  const newCommits = pull.headSha !== current.headSha;
  const approved = current.status === "approved";
  let status = current.status;
  if (!approved) {
    const settled = statusFromGitHub(pull);
    if (settled) status = settled;
    else if (current.status === "closed") status = "pending_review";
    else if (
      current.status === "changes_requested" &&
      (newCommits || action === "review_requested")
    ) {
      status = "pending_review";
    }
  }

  await db
    .update(s.submissions)
    .set({
      ...pullColumns(pull),
      mergedAt: pull.merged ? (current.mergedAt ?? pull.updatedAt) : null,
      status,
      // An approval stays tied to the commit that was approved.
      headSha: approved ? current.headSha : pull.headSha,
      ciSuites: !approved && newCommits ? {} : current.ciSuites,
    })
    .where(eq(s.submissions.id, current.id));
  return done(`Updated a submission (${status.replace("_", " ")})`);
}

export async function applyPullRequest(db: Db, pull: PullInfo, action: string): Promise<Applied> {
  // Locking the repository's assignments handles its pull requests one at a time.
  const assignments = await db
    .select()
    .from(s.assignments)
    .where(eq(s.assignments.repoFullName, pull.repo))
    .orderBy(asc(s.assignments.id))
    .for("update");

  const existing = await findByPull(db, pull.repo, pull.number);
  if (existing) return updateSubmission(db, existing, pull, action);

  const candidates = assignments.filter((assignment) => assignment.published);
  if (candidates.length === 0) return done(`No published assignment uses ${pull.repo}`);

  if (pull.state === "closed") {
    await resolveUnmatched(db, pull);
    return done("A closed pull request that was never a submission");
  }

  const match = await matchPull(db, candidates, pull);
  if (!("reason" in match)) {
    if (await attachPull(db, match.assignment.id, match.userId, pull)) {
      await resolveUnmatched(db, pull);
      return done(`New submission for "${match.assignment.title}"`);
    }
    const [taken] = await db
      .select({ status: s.submissions.status })
      .from(s.submissions)
      .where(
        and(
          eq(s.submissions.assignmentId, match.assignment.id),
          eq(s.submissions.userId, match.userId),
        ),
      );
    const reason = taken?.status === "approved" ? "already_approved" : "another_pr_open";
    await queueUnmatched(db, pull, reason);
    return done("Added to unmatched pull requests");
  }
  await queueUnmatched(db, pull, match.reason);
  return done("Added to unmatched pull requests");
}

/**
 * A review made on GitHub itself. Anyone can review a public pull request, so only a
 * review by someone who is staff on this site counts.
 */
export async function applyReview(db: Db, review: ReviewInfo, now: Date): Promise<Applied> {
  if (review.action !== "submitted") return done("Only newly submitted reviews are copied");
  const reviewerId = review.reviewerId ? await userByGithubId(db, review.reviewerId) : null;
  const reviewer = reviewerId ? await getViewer(db, reviewerId) : null;
  // The app's own reviews land here too, and were already saved when they were made.
  if (!reviewer?.staffRole) return done("Ignored: the reviewer isn't staff");

  const submission = await findByPull(db, review.repo, review.number);
  if (!submission) return done("No submission for this pull request");
  if (reviewer.id === submission.userId) return done("Ignored: a review of their own work");
  const [seen] = await db
    .select({ id: s.submissionFeedback.id })
    .from(s.submissionFeedback)
    .where(eq(s.submissionFeedback.githubReviewId, review.reviewId));
  if (seen) return done("This review is already saved");

  const verdict = {
    reviewerId: reviewer.id,
    body: review.body,
    githubReviewId: review.reviewId,
    now,
  };
  // A review of older commits is feedback, not a decision about what's there now.
  const decides = isReviewable(submission) && review.commitId === submission.headSha;
  if (review.state === "approved" && decides) {
    return done("Approved from GitHub", await markApproved(db, submission, verdict));
  }
  if (review.state === "changes_requested" && decides && !submission.mergedAt) {
    return done(
      "Changes requested from GitHub",
      await markChangesRequested(db, submission, verdict),
    );
  }
  if (!review.body.trim()) return done("Nothing to copy from this review");
  await saveFeedback(db, submission.id, "comment", verdict);
  return done("Copied a staff comment");
}

export async function applyCheckSuite(
  db: Db,
  suite: ReturnType<typeof readCheckSuite>,
): Promise<Applied> {
  const rows = await db
    .select()
    .from(s.submissions)
    .where(
      and(eq(s.submissions.repoFullName, suite.repo), eq(s.submissions.headSha, suite.headSha)),
    )
    .for("update");
  for (const row of rows) {
    await db
      .update(s.submissions)
      .set({ ciSuites: { ...row.ciSuites, [suite.appId]: suite.state } })
      .where(eq(s.submissions.id, row.id));
  }
  return done(rows.length ? "Saved a CI result" : "No submission is at this commit");
}
