"use server";

/** The pull request queue: TAs review as well as mentors (SPEC §5.4). */
import { redirect } from "next/navigation";
import { z } from "zod";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { dispatchEmails } from "@/lib/email/dispatch";
import { GitHubError } from "@/lib/github/client";
import { processNow } from "@/lib/github/dispatch";
import {
  approveSubmission,
  refreshSubmission,
  requestChanges,
  SubmissionError,
} from "@/lib/github/review";
import { githubClient } from "@/lib/github/server";
import {
  assignUnmatched,
  dismissUnmatched,
  rematchUnmatched,
  UnmatchedError,
} from "@/lib/github/unmatched";
import { unprocessedEventIds } from "@/lib/github/webhook";
import type { ReviewState } from "./state";

const NOT_SET_UP = "The GitHub App isn't set up yet. See the README.";

/** Errors written for the reviewer. Anything else is a real fault. */
const explain = (error: unknown) => {
  if (
    error instanceof SubmissionError ||
    error instanceof UnmatchedError ||
    error instanceof GitHubError
  ) {
    return error.message;
  }
  throw error;
};

export async function reviewSubmissionAction(
  submissionId: string,
  expectedSha: string,
  previous: ReviewState,
  data: FormData,
): Promise<ReviewState> {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(submissionId);
  const intent = z.enum(["approve", "changes"]).parse(data.get("intent"));
  const comment = String(data.get("comment") ?? "").replace(/\r\n/g, "\n");
  const github = githubClient();
  if (!github) return { error: NOT_SET_UP };

  const request = {
    submissionId: id,
    expectedSha: z.string().max(64).parse(expectedSha),
    comment,
    reviewer: { id: viewer.id, staffRole: viewer.staffRole },
  };
  let warnings: string[];
  try {
    const result =
      intent === "approve"
        ? await approveSubmission(getDb(), github, {
            ...request,
            merge: data.get("merge") === "on",
          })
        : await requestChanges(getDb(), github, request);
    await dispatchEmails(result.emailIds);
    warnings = result.warnings;
  } catch (error) {
    return { error: explain(error) };
  }
  const query = new URLSearchParams({ done: intent });
  if (warnings.length) query.set("warning", warnings.join(" "));
  redirect(staffHref(`/submissions/${id}?${query}`));
}

export async function refreshSubmissionAction(submissionId: string) {
  await requireStaff("ta");
  const id = z.uuid().parse(submissionId);
  const github = githubClient();
  let query = new URLSearchParams({ done: "refreshed" });
  try {
    if (!github) throw new SubmissionError(NOT_SET_UP);
    await refreshSubmission(getDb(), github, id);
  } catch (error) {
    query = new URLSearchParams({ error: explain(error) });
  }
  redirect(staffHref(`/submissions/${id}?${query}`));
}

async function unmatched(run: () => Promise<string>) {
  let query: URLSearchParams;
  try {
    query = new URLSearchParams({ done: await run() });
  } catch (error) {
    query = new URLSearchParams({ error: explain(error) });
  }
  redirect(staffHref(`/submissions/unmatched?${query}`));
}

export async function assignUnmatchedAction(unmatchedId: string, data: FormData) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(unmatchedId);
  await unmatched(async () => {
    const choice = z
      .string()
      .regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/)
      .safeParse(data.get("choice"));
    if (!choice.success) throw new UnmatchedError("Choose a student and assignment first.");
    const [assignmentId, userId] = choice.data.split(":") as [string, string];
    await assignUnmatched(getDb(), {
      id,
      assignmentId: z.uuid().parse(assignmentId),
      userId: z.uuid().parse(userId),
      actorId: viewer.id,
    });
    return "Assigned. It's now in the review queue.";
  });
}

export async function rematchUnmatchedAction(unmatchedId: string) {
  await requireStaff("ta");
  const id = z.uuid().parse(unmatchedId);
  await unmatched(async () => {
    const { outcome, emailIds } = await rematchUnmatched(getDb(), id);
    await dispatchEmails(emailIds);
    return outcome;
  });
}

export async function dismissUnmatchedAction(unmatchedId: string) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(unmatchedId);
  await unmatched(async () => {
    await dismissUnmatched(getDb(), id, viewer.id);
    return "Dismissed.";
  });
}

export async function retryEventsAction() {
  await requireStaff("ta");
  let failed = 0;
  const ids = await unprocessedEventIds(getDb());
  for (const id of ids) {
    if (!(await processNow(id))) failed++;
  }
  redirect(staffHref(`/submissions?retried=${ids.length - failed}&failed=${failed}`));
}
