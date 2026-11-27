/** SPEC §6.5 and §14 phase 9: webhooks, matching, reviews and what students see. */
import { createHmac, generateKeyPairSync, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteRecord, saveRecord } from "../lib/admin/content";
import { AssignmentRuleError, assignments } from "../lib/admin/resources/assignments";
import { grantStaff } from "../lib/admin/staff";
import { resolveSignIn } from "../lib/auth/accounts";
import { identityFromOAuth, identityFromWallet } from "../lib/auth/identity";
import { getAssignmentFor, listAssignmentsFor } from "../lib/coursework/assignments";
import * as s from "../lib/db/schema";
import { createGitHubClient, GitHubError, parsePrivateKey } from "../lib/github/client";
import type { GitHubClient, LivePull } from "../lib/github/client";
import { pickAssignment } from "../lib/github/match-pr";
import { getSubmission, listSubmissions } from "../lib/github/queue";
import { parseRepo } from "../lib/github/repo";
import {
  approveSubmission,
  refreshSubmission,
  requestChanges,
  SubmissionError,
} from "../lib/github/review";
import {
  assignUnmatched,
  dismissUnmatched,
  listUnmatched,
  rematchUnmatched,
} from "../lib/github/unmatched";
import { processDelivery, receiveDelivery, unprocessedEventIds } from "../lib/github/webhook";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const SECRET = "test-webhook-secret-long-enough";
const REPO = "solana-school/week-1";
const t0 = new Date("2027-01-12T10:00:00Z");
const at = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);

let cohortId: string;
let otherCohortId: string;
let assignmentId: string;
let student: string;
let classmate: string;
let outsider: string;
let ta: string;
/** GitHub numeric ids, by the name used here. */
const githubIds = { student: 101, classmate: 102, outsider: 103, ta: 104, mentor: 105 };
type Person = keyof typeof githubIds;

async function githubUser(person: Person) {
  const result = await resolveSignIn(
    db,
    identityFromOAuth("github", String(githubIds[person]), { login: `gh-${person}` }),
    null,
  );
  if ("error" in result) throw new Error(result.error);
  await db.update(s.users).set({ name: person }).where(eq(s.users.id, result.userId));
  return result.userId;
}

const cohort = (slug: string) => ({
  slug,
  name: slug,
  season: "winter" as const,
  year: 2027,
  theme: { season: "winter" as const },
  hero: { tag: "t", headline: "h" },
});

async function assignment(values: Partial<typeof s.assignments.$inferInsert> = {}) {
  const [row] = await db
    .insert(s.assignments)
    .values({
      cohortId,
      slug: "week-1",
      title: "Build a vault",
      repoFullName: REPO,
      points: 25,
      published: true,
      ...values,
    })
    .returning();
  return row!.id;
}

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  for (const table of [
    s.auditLog,
    s.emailOutbox,
    s.webhookEvents,
    s.unmatchedPrs,
    s.users,
    s.cohorts,
    s.staffAllowlist,
  ]) {
    await db.delete(table);
  }
  const cohorts = await db
    .insert(s.cohorts)
    .values([cohort("winter"), cohort("other")])
    .returning();
  cohortId = cohorts[0]!.id;
  otherCohortId = cohorts[1]!.id;
  assignmentId = await assignment();

  student = await githubUser("student");
  classmate = await githubUser("classmate");
  outsider = await githubUser("outsider");
  ta = await githubUser("ta");
  await githubUser("mentor");
  await grantStaff(db, { kind: "github", value: "gh-ta" }, "ta", null);
  await grantStaff(db, { kind: "github", value: "gh-mentor" }, "mentor", null);
  await db.insert(s.cohortMembers).values([
    { cohortId, userId: student, role: "student" },
    { cohortId, userId: classmate, role: "student" },
  ]);
  await db.update(s.users).set({ email: "student@example.com" }).where(eq(s.users.id, student));
});
afterAll(() => client.close());

type PullOptions = {
  action?: string;
  number?: number;
  by?: Person | number;
  sha?: string;
  title?: string;
  branch?: string;
  labels?: string[];
  state?: "open" | "closed";
  merged?: boolean;
  minute?: number;
  repo?: string;
};

function pullPayload({
  action = "opened",
  number = 1,
  by = "student",
  sha = "sha-1",
  title = "My vault",
  branch = "week-1",
  labels = [],
  state = "open",
  merged = false,
  minute = 0,
  repo = "Solana-School/Week-1",
}: PullOptions = {}) {
  const id = typeof by === "number" ? by : githubIds[by];
  return {
    action,
    installation: { id: 77 },
    repository: { full_name: repo },
    pull_request: {
      number,
      title,
      state,
      merged,
      updated_at: at(minute).toISOString(),
      user: { id, login: `gh-${by}` },
      head: { sha, ref: branch },
      labels: labels.map((name) => ({ name })),
    },
  };
}

const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

function receive(
  payload: unknown,
  {
    event = "pull_request",
    deliveryId = randomUUID() as string,
    signature,
    rawBody = JSON.stringify(payload),
  }: { event?: string; deliveryId?: string; signature?: string | null; rawBody?: string } = {},
) {
  return receiveDelivery(
    db,
    {
      rawBody,
      signature: signature === undefined ? sign(rawBody) : signature,
      deliveryId,
      event,
    },
    { secret: SECRET, installationId: "77" },
  );
}

/** The whole path a real delivery takes. */
async function deliver(payload: unknown, event = "pull_request", now = at(1)) {
  const received = await receive(payload, { event });
  expect(received.status).toBe(202);
  return processDelivery(db, received.eventId!, now);
}

const open = (options: PullOptions = {}) => deliver(pullPayload(options));

const submissionOf = async (userId: string, forAssignment = assignmentId) =>
  (await db.select().from(s.submissions)).find(
    (row) => row.userId === userId && row.assignmentId === forAssignment,
  );

/** Like GitHub, never gives two reviews the same id. */
let reviews = 0;

function fakeGitHub(live: Partial<LivePull> = {}) {
  const fake = {
    getPull: vi.fn(async () => ({
      title: "My vault",
      headSha: "sha-1",
      state: "open" as const,
      merged: false,
      updatedAt: at(5),
      ...live,
    })),
    createReview: vi.fn(async () => ({ id: String(9000 + ++reviews) })),
    addLabel: vi.fn(async () => {}),
    merge: vi.fn(async () => {}),
    checks: vi.fn(async () => "none" as const),
    canAccess: vi.fn(async () => true),
  } satisfies GitHubClient;
  return fake;
}

async function review(
  github: GitHubClient,
  intent: "approve" | "changes",
  overrides: Partial<Parameters<typeof approveSubmission>[2]> = {},
) {
  const submission = (await submissionOf(student))!;
  const request = {
    submissionId: submission.id,
    expectedSha: submission.headSha,
    comment: intent === "changes" ? "Please check the PDA seeds." : "Lovely work.",
    reviewer: { id: ta, staffRole: "ta" as const },
    merge: false,
    now: at(10),
    ...overrides,
  };
  return intent === "approve"
    ? approveSubmission(db, github, request)
    : requestChanges(db, github, request);
}

const points = () => db.select().from(s.pointsLedger);
const emails = () => db.select().from(s.emailOutbox);

describe("names and keys", () => {
  it("reads a repository from a name or an address, and refuses anything else", () => {
    expect(parseRepo(" Solana-School/Week-1 ")).toBe(REPO);
    expect(parseRepo("https://github.com/solana-school/week-1.git")).toBe(REPO);
    expect(parseRepo("https://github.com/solana-school/week-1/")).toBe(REPO);
    for (const bad of [
      "week-1",
      "a/b/c",
      "a/..",
      "a/.",
      "https://evil.example/a/b",
      "a/b?x=1",
      "a b/c",
    ]) {
      expect(parseRepo(bad), bad).toBeNull();
    }
  });

  it("accepts the private key as downloaded, escaped, or in base64", () => {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
      publicKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    const expected = privateKey.trim();
    expect(parsePrivateKey(privateKey)).toBe(expected);
    expect(parsePrivateKey(privateKey.replaceAll("\n", "\\n"))).toBe(expected);
    expect(parsePrivateKey(Buffer.from(privateKey).toString("base64"))).toBe(expected);
    // What a multi-line paste into .env.local leaves behind.
    expect(parsePrivateKey("-----BEGIN RSA PRIVATE KEY-----")).toBeNull();
    expect(parsePrivateKey("")).toBeNull();
  });
});

describe("choosing the assignment", () => {
  const candidates = ["week-1", "week-10", "vault"].map((slug) => ({ id: slug, slug }));
  const pick = (pull: Partial<{ labels: string[]; branch: string; title: string }>) =>
    pickAssignment(candidates, { labels: [], branch: "main", title: "Work", ...pull })?.slug ??
    null;

  it("uses a label, then the branch, then the title", () => {
    expect(pick({ labels: ["Assignment:Vault"], branch: "week-1" })).toBe("vault");
    expect(pick({ branch: "week-1" })).toBe("week-1");
    expect(pick({ branch: "assignment/week-10" })).toBe("week-10");
    expect(pick({ branch: "week-1", title: "[vault] mine" })).toBe("week-1");
    expect(pick({ title: "[vault] mine" })).toBe("vault");
  });

  it("gives up rather than guess", () => {
    expect(pick({})).toBeNull();
    expect(pick({ branch: "week-100" })).toBeNull();
    expect(pick({ branch: "week-1/vault" })).toBeNull();
    expect(pick({ labels: ["assignment:week-1", "assignment:vault"] })).toBeNull();
    expect(pick({ labels: ["assignment:typo"], branch: "week-1" })).toBeNull();
  });

  it("takes the only assignment when there's no hint", () => {
    const one = [candidates[0]!];
    const pull = { labels: [], branch: "main", title: "Work" };
    expect(pickAssignment(one, pull)?.slug).toBe("week-1");
  });
});

describe("receiving webhooks", () => {
  it("stores nothing unless the signature matches", async () => {
    const body = JSON.stringify(pullPayload());
    for (const signature of [null, "sha256=00", sign(body, "someone-elses-secret!!")]) {
      expect((await receive(null, { rawBody: body, signature })).status).toBe(401);
    }
    expect((await receive(null, { rawBody: `${body} `, signature: sign(body) })).status).toBe(401);
    expect(await db.select().from(s.webhookEvents)).toEqual([]);
  });

  it("ignores other events and installations, and wants JSON", async () => {
    expect(await receive(pullPayload(), { event: "issues" })).toMatchObject({ status: 200 });
    expect(await receive({ ...pullPayload(), installation: { id: 1 } })).not.toHaveProperty(
      "eventId",
    );
    expect((await receive(null, { rawBody: "payload=%7B%7D" })).status).toBe(400);
    expect(await db.select().from(s.webhookEvents)).toEqual([]);
  });

  it("processes each delivery once", async () => {
    const first = await receive(pullPayload(), { deliveryId: "d-1" });
    await processDelivery(db, first.eventId!, at(1));
    expect(await receive(pullPayload(), { deliveryId: "d-1" })).toEqual({
      status: 200,
      message: "Already processed",
    });
    expect((await processDelivery(db, first.eventId!)).outcome).toBe("Already processed");
    expect(await db.select().from(s.submissions)).toHaveLength(1);
  });

  it("keeps a failed event so it can be tried again", async () => {
    const bad = await receive({ installation: { id: 77 } }, { deliveryId: "d-bad" });
    await expect(processDelivery(db, bad.eventId!)).rejects.toThrow();
    const [stored] = await db.select().from(s.webhookEvents);
    expect(stored).toMatchObject({ processedAt: null, error: "ZodError" });
    expect(await unprocessedEventIds(db)).toEqual([bad.eventId]);
    // Redelivering it from GitHub hands back the same event.
    expect(await receive({ installation: { id: 77 } }, { deliveryId: "d-bad" })).toMatchObject({
      status: 202,
      eventId: bad.eventId,
    });
  });
});

describe("opening a pull request", () => {
  it("creates a submission that the student can see", async () => {
    await open({ title: "My vault" });
    expect(await submissionOf(student)).toMatchObject({
      status: "pending_review",
      repoFullName: REPO,
      prNumber: 1,
      prAuthor: "gh-student",
      prUrl: `https://github.com/${REPO}/pull/1`,
      headSha: "sha-1",
    });
    expect(await listAssignmentsFor(db, student)).toMatchObject([
      { id: assignmentId, submissionStatus: "pending_review" },
    ]);
    expect(await listSubmissions(db, "pending_review")).toMatchObject([
      { student: "student", prTitle: "My vault", ci: "none" },
    ]);
  });

  it("ignores repositories no published assignment uses", async () => {
    await open({ repo: "someone/else" });
    await db.update(s.assignments).set({ published: false });
    await open();
    expect(await db.select().from(s.submissions)).toEqual([]);
    expect(await db.select().from(s.unmatchedPrs)).toEqual([]);
  });

  it("queues what it can't place, with the reason", async () => {
    await open({ number: 1, by: 999_999 });
    await open({ number: 2, by: "outsider" });
    await open({ number: 3 });
    await open({ number: 4 });
    await assignment({ slug: "bonus", title: "Bonus" });
    await open({ number: 5, by: "classmate", branch: "main" });
    const reasons = new Map((await listUnmatched(db)).map((row) => [row.pull.number, row.reason]));
    expect(reasons.get(1)).toContain("linked this GitHub account");
    expect(reasons.get(2)).toContain("isn't a student");
    expect(reasons.get(4)).toContain("already has another pull request");
    expect(reasons.get(5)).toContain("isn't clear");
    expect(reasons.size).toBe(4);
  });

  it("doesn't match someone who was removed from the class", async () => {
    await db
      .update(s.cohortMembers)
      .set({ status: "dropped" })
      .where(eq(s.cohortMembers.userId, student));
    await open();
    expect(await submissionOf(student)).toBeUndefined();
  });

  it("replaces a closed attempt with a new one", async () => {
    await open({ number: 1 });
    await open({ number: 1, action: "closed", state: "closed", minute: 1 });
    await open({ number: 2, sha: "sha-2", minute: 2 });
    expect(await submissionOf(student)).toMatchObject({ prNumber: 2, status: "pending_review" });
  });
});

describe("later changes on GitHub", () => {
  it("goes back into review after new commits or a re-request", async () => {
    await open();
    await review(fakeGitHub(), "changes");
    await open({ action: "edited", title: "Renamed", minute: 20 });
    expect(await submissionOf(student)).toMatchObject({
      status: "changes_requested",
      prTitle: "Renamed",
    });
    await open({ action: "synchronize", sha: "sha-2", minute: 21 });
    expect(await submissionOf(student)).toMatchObject({
      status: "pending_review",
      headSha: "sha-2",
    });
    await review(fakeGitHub({ headSha: "sha-2" }), "changes");
    await open({ action: "review_requested", sha: "sha-2", minute: 22 });
    expect((await submissionOf(student))!.status).toBe("pending_review");
  });

  it("skips a delivery older than what's saved", async () => {
    await open({ sha: "sha-2", minute: 5 });
    await open({ action: "closed", state: "closed", sha: "sha-1", minute: 1 });
    expect(await submissionOf(student)).toMatchObject({
      status: "pending_review",
      headSha: "sha-2",
    });
  });

  it("closes, reopens, and keeps work merged before approval reviewable", async () => {
    await open();
    await open({ action: "closed", state: "closed", minute: 1 });
    expect((await submissionOf(student))!.status).toBe("closed");
    await open({ action: "reopened", minute: 2 });
    expect((await submissionOf(student))!.status).toBe("pending_review");
    await open({ action: "closed", state: "closed", merged: true, minute: 3 });
    // Merged but unapproved stays in the queue.
    expect(await listSubmissions(db, "pending_review")).toHaveLength(1);
    await review(fakeGitHub({ state: "closed", merged: true }), "approve", { merge: true });
    expect((await submissionOf(student))!.status).toBe("approved");
  });

  it("lets a new pull request replace a merged one that wasn't approved", async () => {
    await open();
    await open({ action: "closed", state: "closed", merged: true, minute: 1 });
    await open({ number: 2, sha: "sha-2", minute: 2 });
    expect(await submissionOf(student)).toMatchObject({
      prNumber: 2,
      status: "pending_review",
      mergedAt: null,
    });
  });

  it("leaves an approval tied to the commit that was approved", async () => {
    await open();
    await review(fakeGitHub(), "approve");
    await open({ action: "synchronize", sha: "sha-9", minute: 20 });
    await open({ action: "closed", state: "closed", sha: "sha-9", minute: 21 });
    expect(await submissionOf(student)).toMatchObject({ status: "approved", headSha: "sha-1" });
  });

  it("records CI for the current commit only", async () => {
    await open();
    const suite = (sha: string, app: number, conclusion: string | null) =>
      deliver(
        {
          installation: { id: 77 },
          repository: { full_name: REPO },
          check_suite: { head_sha: sha, conclusion, app: { id: app } },
        },
        "check_suite",
      );
    const ci = async () => (await listSubmissions(db))[0]!.ci;
    await suite("sha-1", 1, "success");
    expect(await ci()).toBe("success");
    await suite("sha-1", 2, "failure");
    expect(await ci()).toBe("failure");
    await open({ action: "synchronize", sha: "sha-2", minute: 1 });
    await suite("sha-1", 2, "failure");
    expect(await ci()).toBe("none");
  });

  it("can be refreshed from GitHub when a webhook goes missing", async () => {
    await open();
    await review(fakeGitHub(), "changes");
    const { id } = (await submissionOf(student))!;
    await refreshSubmission(db, fakeGitHub({ headSha: "sha-2", updatedAt: at(30) }), id);
    expect(await submissionOf(student)).toMatchObject({
      status: "pending_review",
      headSha: "sha-2",
    });
  });
});

describe("approving from the staff area", () => {
  beforeEach(() => open());

  it("approves on GitHub and updates what the student sees", async () => {
    const github = fakeGitHub();
    const result = await review(github, "approve");
    expect(github.createReview).toHaveBeenCalledWith(REPO, 1, {
      event: "APPROVE",
      body: "Lovely work.",
      commitId: "sha-1",
    });
    expect(github.addLabel).toHaveBeenCalledWith(REPO, 1, "approved");
    expect(github.merge).not.toHaveBeenCalled();
    expect(result.warnings).toEqual([]);

    expect(await getAssignmentFor(db, student, assignmentId)).toMatchObject({
      submissionStatus: "approved",
      feedback: [{ kind: "approved", body: "Lovely work.", author: "ta" }],
    });
    expect(await points()).toMatchObject([{ userId: student, cohortId, amount: 25 }]);
    expect(await emails()).toMatchObject([
      { template: "assignment-approved", toEmail: "student@example.com" },
    ]);
    expect(result.emailIds).toHaveLength(1);
    const [log] = await db
      .select()
      .from(s.auditLog)
      .where(eq(s.auditLog.action, "submission.approve"));
    expect(log).toMatchObject({ actorId: ta });
  });

  it("merges only when asked, at the reviewed commit", async () => {
    const github = fakeGitHub();
    await review(github, "approve", { merge: true });
    expect(github.merge).toHaveBeenCalledWith(REPO, 1, "sha-1");
    expect((await submissionOf(student))!.mergedAt).toEqual(at(10));
  });

  it("keeps the approval and warns if the label or merge fails", async () => {
    const github = fakeGitHub();
    github.addLabel.mockRejectedValue(new GitHubError("No permission."));
    github.merge.mockRejectedValue(new GitHubError("Conflicts."));
    const { warnings } = await review(github, "approve", { merge: true });
    expect(warnings).toHaveLength(2);
    expect(await submissionOf(student)).toMatchObject({ status: "approved", mergedAt: null });
  });

  it("changes nothing if GitHub refuses the review", async () => {
    const github = fakeGitHub();
    github.createReview.mockRejectedValue(new GitHubError("No."));
    await expect(review(github, "approve")).rejects.toThrow(GitHubError);
    expect((await submissionOf(student))!.status).toBe("pending_review");
    expect(await points()).toEqual([]);
    expect(await emails()).toEqual([]);
  });

  it("never approves code the reviewer hasn't seen", async () => {
    const pushed = fakeGitHub({ headSha: "sha-2" });
    await expect(review(pushed, "approve")).rejects.toThrow("New commits");
    const oldPage = fakeGitHub();
    await expect(review(oldPage, "approve", { expectedSha: "sha-0" })).rejects.toThrow(
      "New commits",
    );
    const shut = fakeGitHub({ state: "closed" });
    await expect(review(shut, "approve")).rejects.toThrow("without merging");
    for (const github of [pushed, oldPage, shut]) {
      expect(github.createReview).not.toHaveBeenCalled();
    }
  });

  it("can't happen twice, so points are awarded once", async () => {
    await review(fakeGitHub(), "approve");
    await expect(review(fakeGitHub(), "approve")).rejects.toThrow(SubmissionError);
    expect(await points()).toHaveLength(1);
    expect(await emails()).toHaveLength(1);
  });

  it("stops a TA approving their own work, but not a mentor", async () => {
    const { userId } = (await submissionOf(student))!;
    await expect(
      review(fakeGitHub(), "approve", { reviewer: { id: userId, staffRole: "ta" } }),
    ).rejects.toThrow("your own work");
    await review(fakeGitHub(), "approve", { reviewer: { id: userId, staffRole: "mentor" } });
    expect((await submissionOf(student))!.status).toBe("approved");
  });

  it("falls back to the email on the application", async () => {
    await db.update(s.users).set({ email: null }).where(eq(s.users.id, student));
    await db.insert(s.applications).values({
      cohortId,
      userId: student,
      status: "accepted",
      answers: { email: "form@example.com" },
    });
    await review(fakeGitHub(), "approve");
    expect((await emails())[0]!.toEmail).toBe("form@example.com");
  });
});

describe("requesting changes", () => {
  beforeEach(() => open());

  it("posts the comment to GitHub and shows it to the student", async () => {
    const github = fakeGitHub();
    await review(github, "changes");
    expect(github.createReview).toHaveBeenCalledWith(REPO, 1, {
      event: "REQUEST_CHANGES",
      body: "Please check the PDA seeds.",
      commitId: "sha-1",
    });
    expect(await getAssignmentFor(db, student, assignmentId)).toMatchObject({
      submissionStatus: "changes_requested",
      feedback: [{ kind: "changes_requested", body: "Please check the PDA seeds." }],
    });
    expect(await emails()).toMatchObject([{ template: "changes-requested" }]);
    expect(await points()).toEqual([]);
  });

  it("needs a comment, and an unmerged pull request", async () => {
    const github = fakeGitHub();
    await expect(review(github, "changes", { comment: "  " })).rejects.toThrow("needs to change");
    await expect(review(fakeGitHub({ merged: true, state: "closed" }), "changes")).rejects.toThrow(
      "already merged",
    );
    expect(github.createReview).not.toHaveBeenCalled();
  });
});

describe("reviews made on GitHub", () => {
  beforeEach(() => open());

  const onGitHub = (
    by: Person,
    state: string,
    { id = 500, commit = "sha-1", body = "From GitHub" } = {},
  ) =>
    deliver(
      {
        action: "submitted",
        installation: { id: 77 },
        repository: { full_name: REPO },
        pull_request: { number: 1 },
        review: { id, state, body, commit_id: commit, user: { id: githubIds[by], login: by } },
      },
      "pull_request_review",
    );

  it("ignores anyone who isn't staff, even on a public repository", async () => {
    for (const person of ["student", "classmate", "outsider"] as const) {
      await onGitHub(person, "approved", { id: githubIds[person] });
    }
    expect((await submissionOf(student))!.status).toBe("pending_review");
    expect(await db.select().from(s.submissionFeedback)).toEqual([]);
    expect(await points()).toEqual([]);
  });

  it("stops counting a reviewer once they're off the allowlist", async () => {
    await db.delete(s.staffAllowlist).where(eq(s.staffAllowlist.githubLogin, "gh-ta"));
    await onGitHub("ta", "approved");
    expect((await submissionOf(student))!.status).toBe("pending_review");
  });

  it("counts a staff approval", async () => {
    await onGitHub("ta", "approved");
    expect((await submissionOf(student))!.status).toBe("approved");
    expect(await points()).toHaveLength(1);
  });

  it("treats a review of older commits as a comment", async () => {
    await onGitHub("mentor", "approved", { commit: "sha-0" });
    expect((await submissionOf(student))!.status).toBe("pending_review");
    expect(await db.select().from(s.submissionFeedback)).toMatchObject([{ kind: "comment" }]);
    expect(await points()).toEqual([]);
  });

  it("copies changes requested and comments, once each", async () => {
    await onGitHub("ta", "changes_requested", { id: 1 });
    await onGitHub("ta", "changes_requested", { id: 1 });
    await onGitHub("ta", "commented", { id: 2 });
    await onGitHub("ta", "commented", { id: 3, body: "" });
    expect((await submissionOf(student))!.status).toBe("changes_requested");
    const { id } = (await submissionOf(student))!;
    expect((await getSubmission(db, id))!.feedback).toHaveLength(2);
  });
});

describe("what students can see", () => {
  it("shows only your own submission and feedback", async () => {
    await open();
    await review(fakeGitHub(), "changes");
    expect(await getAssignmentFor(db, classmate, assignmentId)).toMatchObject({
      submissionStatus: null,
      prUrl: null,
      feedback: [],
    });
  });

  it("hides drafts, other classes, and everything from non-members", async () => {
    const draft = await assignment({ slug: "draft", published: false });
    const elsewhere = await assignment({ slug: "elsewhere", cohortId: otherCohortId });
    expect((await listAssignmentsFor(db, student)).map((a) => a.id)).toEqual([assignmentId]);
    for (const id of [draft, elsewhere]) {
      expect(await getAssignmentFor(db, student, id)).toBeNull();
    }
    expect(await listAssignmentsFor(db, outsider)).toEqual([]);
    expect(await getAssignmentFor(db, outsider, assignmentId)).toBeNull();
  });
});

describe("unmatched pull requests", () => {
  const entry = async () => (await listUnmatched(db))[0]!;

  it("offers only students whose class uses the repository", async () => {
    await open({ by: 999_999 });
    expect((await entry()).choices.map((c) => c.student)).toEqual(["classmate", "student"]);
    await expect(
      assignUnmatched(db, { id: (await entry()).id, assignmentId, userId: outsider, actorId: ta }),
    ).rejects.toThrow("Choose a student");
  });

  it("can be assigned by hand, and later events then follow it", async () => {
    await open({ by: 999_999 });
    await assignUnmatched(db, {
      id: (await entry()).id,
      assignmentId,
      userId: classmate,
      actorId: ta,
    });
    expect(await listUnmatched(db)).toEqual([]);
    await open({ by: 999_999, action: "synchronize", sha: "sha-2", minute: 3 });
    expect(await submissionOf(classmate)).toMatchObject({ prNumber: 1, headSha: "sha-2" });
    expect(await listUnmatched(db)).toEqual([]);
  });

  it("replaces an open pull request, never an approved one", async () => {
    await open({ number: 1 });
    await open({ number: 2 });
    const assign = async () =>
      assignUnmatched(db, { id: (await entry()).id, assignmentId, userId: student, actorId: ta });
    await review(fakeGitHub(), "approve");
    await expect(assign()).rejects.toThrow("already approved");

    await db.update(s.submissions).set({ status: "pending_review" });
    await assign();
    expect((await submissionOf(student))!.prNumber).toBe(2);
  });

  it("matches again once the student links GitHub", async () => {
    const wallet = await resolveSignIn(db, identityFromWallet("So1111111111111111"), null);
    if ("error" in wallet) throw new Error(wallet.error);
    await db.insert(s.cohortMembers).values({ cohortId, userId: wallet.userId, role: "student" });
    await open({ by: 555 });
    await resolveSignIn(db, identityFromOAuth("github", "555", { login: "late" }), wallet.userId);
    await rematchUnmatched(db, (await entry()).id);
    expect(await submissionOf(wallet.userId)).toMatchObject({ prNumber: 1 });
  });

  it("stays dismissed when the pull request changes", async () => {
    await open({ by: 999_999 });
    await dismissUnmatched(db, (await entry()).id, ta);
    await open({ by: 999_999, action: "synchronize", sha: "sha-2", minute: 1 });
    expect(await listUnmatched(db)).toEqual([]);
  });
});

describe("editing assignments", () => {
  const values = () => ({
    cohortId,
    title: "Escrow",
    slug: "week-2",
    brief: "# Build it",
    repoFullName: "https://github.com/Solana-School/Week-2",
    templateRepo: "",
    dueAtLocal: "2027-01-20T23:59",
    dueTimezone: "Asia/Kolkata",
    points: "10",
    required: true,
    published: true,
  });

  it("normalises the repository and keeps the due time in its timezone", async () => {
    const result = await saveRecord(db, assignments, null, values(), ta);
    if (!result.ok) throw new Error(result.message);
    const [row] = await db.select().from(s.assignments).where(eq(s.assignments.id, result.id));
    expect(row!.repoFullName).toBe("solana-school/week-2");
    expect(row!.dueAt).toEqual(new Date("2027-01-20T18:29:00Z"));
    expect(await assignments.load(db, result.id)).toMatchObject({
      dueAtLocal: "2027-01-20T23:59",
    });
  });

  it("won't publish without a repository, or accept a bad one", async () => {
    for (const repoFullName of ["", "not a repo"]) {
      expect(
        await saveRecord(db, assignments, null, { ...values(), repoFullName }, ta),
      ).toMatchObject({ ok: false, errors: { repoFullName: expect.any(String) } });
    }
  });

  it("can't be deleted or moved once someone has submitted", async () => {
    await open();
    await expect(deleteRecord(db, assignments, assignmentId, ta)).rejects.toThrow(
      AssignmentRuleError,
    );
    const moved = { ...values(), slug: "week-1", cohortId: otherCohortId };
    await expect(saveRecord(db, assignments, assignmentId, moved, ta)).rejects.toThrow(
      "another class",
    );
  });
});

describe("the real GitHub client", () => {
  afterAll(() => vi.unstubAllGlobals());

  it("calls the right endpoints with the installation's token", async () => {
    const calls: { request: string; body: unknown; auth: string }[] = [];
    // No network: every request is answered here.
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      const isToken = url.endsWith("/access_tokens");
      calls.push({
        request: `${init.method} ${url.replace("https://api.github.com", "")}`,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
        auth: headers.authorization!.split(" ")[0]!,
      });
      const data = isToken
        ? {
            token: "installation-token",
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
            permissions: {},
            repository_selection: "all",
          }
        : { id: 42, check_runs: [{ conclusion: "success" }, { conclusion: null }] };
      return new Response(JSON.stringify(data), {
        status: isToken ? 201 : 200,
        headers: { "content-type": "application/json" },
      });
    });
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
      publicKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    const github = createGitHubClient({ appId: "1", privateKey, installationId: 77 });

    expect(await github.createReview("a/b", 3, { event: "APPROVE", commitId: "abc" })).toEqual({
      id: "42",
    });
    await github.addLabel("a/b", 3, "approved");
    await github.merge("a/b", 3, "abc");
    expect(await github.checks("a/b", "abc")).toBe("pending");

    expect(calls[0]).toMatchObject({
      request: "POST /app/installations/77/access_tokens",
      auth: "bearer",
    });
    expect(calls.slice(1)).toMatchObject([
      {
        request: "POST /repos/a/b/pulls/3/reviews",
        body: { event: "APPROVE", commit_id: "abc" },
        auth: "token",
      },
      { request: "POST /repos/a/b/issues/3/labels", body: { labels: ["approved"] } },
      { request: "PUT /repos/a/b/pulls/3/merge", body: { sha: "abc" } },
      { request: "GET /repos/a/b/commits/abc/check-runs?per_page=100" },
    ]);

    vi.stubGlobal("fetch", async () =>
      Response.json({ message: "secret detail" }, { status: 404 }),
    );
    await expect(github.getPull("a/b", 3)).rejects.toThrow("Is the App installed");
    expect(await github.canAccess("a/b")).toBe(false);
  });
});
