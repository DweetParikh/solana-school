/** Which student and which assignment a pull request belongs to (SPEC §6.5). */
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import type { PullInfo } from "./events";

export const unmatchedReasons = {
  no_linked_account: "Nobody on the site has linked this GitHub account",
  not_in_class: "The author isn't a student in a class that uses this repository",
  ambiguous: "It isn't clear which assignment this is for",
  another_pr_open: "The student already has another pull request for this assignment",
  already_approved: "The student's work for this assignment is already approved",
} as const;
export type UnmatchedReason = keyof typeof unmatchedReasons;

type Candidate = { id: string; slug: string };

/**
 * A label (`assignment:<slug>`) is the clearest hint, then the branch name, then
 * "[slug]" at the start of the title. With no hint, only a lone candidate is accepted.
 */
export function pickAssignment<T extends Candidate>(
  candidates: T[],
  pull: Pick<PullInfo, "labels" | "branch" | "title">,
): T | null {
  const labels = pull.labels
    .map((label) => label.toLowerCase())
    .filter((label) => label.startsWith("assignment:"))
    .map((label) => label.slice("assignment:".length).trim());
  // A label is deliberate, so one that names nothing here is never overridden.
  if (labels.length > 0) {
    const named = candidates.filter((c) => labels.includes(c.slug));
    return named.length === 1 ? named[0]! : null;
  }

  // Whole parts only, so "week-1" doesn't claim the branch "week-10".
  const parts = pull.branch.toLowerCase().split("/");
  const title = /^\s*\[([a-z0-9-]+)\]/.exec(pull.title.toLowerCase())?.[1];
  for (const matches of [
    candidates.filter((c) => parts.includes(c.slug)),
    candidates.filter((c) => c.slug === title),
  ]) {
    if (matches.length > 0) return matches.length === 1 ? matches[0]! : null;
  }
  return candidates.length === 1 ? candidates[0]! : null;
}

/** The site user who linked this GitHub account. Matched by id, which never changes. */
export async function userByGithubId(db: Db, githubId: string) {
  const [account] = await db
    .select({ userId: s.accounts.userId })
    .from(s.accounts)
    .where(and(eq(s.accounts.provider, "github"), eq(s.accounts.providerAccountId, githubId)));
  return account?.userId ?? null;
}

export async function matchPull<T extends Candidate & { cohortId: string }>(
  db: Db,
  candidates: T[],
  pull: PullInfo,
): Promise<{ assignment: T; userId: string } | { reason: UnmatchedReason }> {
  const userId = await userByGithubId(db, pull.authorId);
  if (!userId) return { reason: "no_linked_account" };

  const places = await db
    .select({ cohortId: s.cohortMembers.cohortId })
    .from(s.cohortMembers)
    .where(
      and(
        eq(s.cohortMembers.userId, userId),
        eq(s.cohortMembers.role, "student"),
        ne(s.cohortMembers.status, "dropped"),
        inArray(
          s.cohortMembers.cohortId,
          candidates.map((c) => c.cohortId),
        ),
      ),
    );
  const mine = candidates.filter((c) => places.some((p) => p.cohortId === c.cohortId));
  if (mine.length === 0) return { reason: "not_in_class" };

  const assignment = pickAssignment(mine, pull);
  return assignment ? { assignment, userId } : { reason: "ambiguous" };
}
