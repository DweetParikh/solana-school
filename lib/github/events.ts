/** The parts of GitHub's webhook payloads the app reads. Anything else is ignored. */
import { z } from "zod";
import { parseRepo } from "./repo";

const repository = z.object({
  full_name: z.string().transform((value, ctx) => {
    const repo = parseRepo(value);
    if (repo) return repo;
    ctx.addIssue({ code: "custom", message: "Not a repository name" });
    return z.NEVER;
  }),
});

const account = z.object({ id: z.number().int(), login: z.string() });

const pullRequestPayload = z.object({
  action: z.string(),
  repository,
  pull_request: z.object({
    number: z.number().int().positive(),
    title: z.string(),
    state: z.enum(["open", "closed"]),
    merged: z.boolean().optional(),
    updated_at: z.coerce.date(),
    // Null when the author's account has been deleted.
    user: account.nullable(),
    head: z.object({ sha: z.string().min(1), ref: z.string() }),
    labels: z.array(z.object({ name: z.string() })).default([]),
  }),
});

/** A pull request as the app sees it. Also what the unmatched queue stores. */
export const pullInfo = z.object({
  repo: z.string(),
  number: z.number().int(),
  title: z.string(),
  headSha: z.string(),
  branch: z.string(),
  labels: z.array(z.string()),
  state: z.enum(["open", "closed"]),
  merged: z.boolean(),
  authorId: z.string(),
  authorLogin: z.string(),
  updatedAt: z.coerce.date(),
});
export type PullInfo = z.infer<typeof pullInfo>;

export function readPullRequest(payload: unknown): { action: string; pull: PullInfo | null } {
  const { action, repository, pull_request: pr } = pullRequestPayload.parse(payload);
  if (!pr.user) return { action, pull: null };
  return {
    action,
    pull: {
      repo: repository.full_name,
      number: pr.number,
      title: pr.title.slice(0, 300),
      headSha: pr.head.sha,
      branch: pr.head.ref,
      labels: pr.labels.map((label) => label.name),
      state: pr.state,
      merged: pr.merged ?? false,
      authorId: String(pr.user.id),
      authorLogin: pr.user.login,
      updatedAt: pr.updated_at,
    },
  };
}

const reviewPayload = z.object({
  action: z.string(),
  repository,
  pull_request: z.object({ number: z.number().int().positive() }),
  review: z.object({
    id: z.number().int(),
    // Webhooks send lowercase; the REST API sends capitals.
    state: z.string().transform((value) => value.toLowerCase()),
    body: z.string().nullable(),
    commit_id: z.string().nullable(),
    user: account.nullable(),
  }),
});

export function readReview(payload: unknown) {
  const { action, repository, pull_request, review } = reviewPayload.parse(payload);
  return {
    action,
    repo: repository.full_name,
    number: pull_request.number,
    reviewId: String(review.id),
    state: review.state,
    body: (review.body ?? "").slice(0, 20_000),
    commitId: review.commit_id,
    reviewerId: review.user ? String(review.user.id) : null,
  };
}
export type ReviewInfo = ReturnType<typeof readReview>;

const checkSuitePayload = z.object({
  repository,
  check_suite: z.object({
    head_sha: z.string(),
    conclusion: z.string().nullable(),
    app: z.object({ id: z.number().int() }).nullable(),
  }),
});

export type CiState = "success" | "failure" | "pending";

export const ciState = (conclusion: string | null): CiState => {
  if (conclusion === null) return "pending";
  return ["success", "neutral", "skipped"].includes(conclusion) ? "success" : "failure";
};

export function readCheckSuite(payload: unknown) {
  const { repository, check_suite: suite } = checkSuitePayload.parse(payload);
  return {
    repo: repository.full_name,
    headSha: suite.head_sha,
    appId: String(suite.app?.id ?? "unknown"),
    state: ciState(suite.conclusion),
  };
}

/** One answer for several results: any failure wins, then anything still running. */
export function combineCi(states: CiState[]): CiState | "none" {
  if (states.length === 0) return "none";
  if (states.includes("failure")) return "failure";
  return states.includes("pending") ? "pending" : "success";
}
