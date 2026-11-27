/** Pull requests the app couldn't place by itself, sorted out by staff (SPEC §6.5). */
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { pullInfo } from "./events";
import { unmatchedReasons, type UnmatchedReason } from "./match-pr";
import { pullUrl } from "./repo";
import { applyPullRequest, attachPull } from "./submissions";

export class UnmatchedError extends Error {}

const readSummary = (summary: Record<string, unknown>) => ({
  pull: pullInfo.parse(summary),
  reason: unmatchedReasons[summary.reason as UnmatchedReason] ?? "Not matched",
});

/** Students who could own a pull request in this repository, one per assignment. */
function choicesFor(db: Db, repos: string[]) {
  return db
    .select({
      repo: s.assignments.repoFullName,
      assignmentId: s.assignments.id,
      assignment: s.assignments.title,
      userId: s.users.id,
      student: s.users.name,
      cohort: s.cohorts.name,
    })
    .from(s.assignments)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.assignments.cohortId))
    .innerJoin(s.cohortMembers, eq(s.cohortMembers.cohortId, s.assignments.cohortId))
    .innerJoin(s.users, eq(s.users.id, s.cohortMembers.userId))
    .where(
      and(
        inArray(s.assignments.repoFullName, repos),
        eq(s.assignments.published, true),
        eq(s.cohortMembers.role, "student"),
        ne(s.cohortMembers.status, "dropped"),
      ),
    )
    .orderBy(asc(s.users.name), asc(s.assignments.title));
}

export async function listUnmatched(db: Db) {
  const rows = await db
    .select()
    .from(s.unmatchedPrs)
    .where(eq(s.unmatchedPrs.resolved, false))
    .orderBy(desc(s.unmatchedPrs.updatedAt));
  if (rows.length === 0) return [];
  const choices = await choicesFor(db, [...new Set(rows.map((row) => row.repoFullName))]);
  return rows.map((row) => ({
    id: row.id,
    url: pullUrl(row.repoFullName, row.prNumber),
    ...readSummary(row.payloadSummary),
    choices: choices.filter((choice) => choice.repo === row.repoFullName),
  }));
}

async function openEntry(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(s.unmatchedPrs)
    .where(and(eq(s.unmatchedPrs.id, id), eq(s.unmatchedPrs.resolved, false)))
    .for("update");
  if (!row) throw new UnmatchedError("That pull request was already dealt with.");
  return row;
}

const close = (db: Db, id: string) =>
  db.update(s.unmatchedPrs).set({ resolved: true }).where(eq(s.unmatchedPrs.id, id));

/** Staff say whose it is. This may replace the student's unapproved pull request. */
export function assignUnmatched(
  db: Db,
  {
    id,
    assignmentId,
    userId,
    actorId,
  }: { id: string; assignmentId: string; userId: string; actorId: string },
) {
  return db.transaction(async (tx) => {
    const entry = await openEntry(tx, id);
    const { pull } = readSummary(entry.payloadSummary);
    const allowed = (await choicesFor(tx, [pull.repo])).some(
      (c) => c.assignmentId === assignmentId && c.userId === userId,
    );
    if (!allowed) {
      throw new UnmatchedError(
        "Choose a student in a class whose assignment uses this repository.",
      );
    }

    const slot = and(
      eq(s.submissions.assignmentId, assignmentId),
      eq(s.submissions.userId, userId),
    );
    const [current] = await tx.select().from(s.submissions).where(slot).for("update");
    if (current?.status === "approved") {
      throw new UnmatchedError("That student's work is already approved.");
    }
    if (current) {
      await tx.update(s.submissions).set({ status: "closed" }).where(slot);
    }
    await attachPull(tx, assignmentId, userId, pull);
    await close(tx, id);
    await audit(tx, {
      actorId,
      action: "submission.assign",
      entityType: "pull_request",
      entityId: `${pull.repo}#${pull.number}`,
      diff: { assignmentId: { from: null, to: assignmentId }, userId: { from: null, to: userId } },
    });
  });
}

export function dismissUnmatched(db: Db, id: string, actorId: string) {
  return db.transaction(async (tx) => {
    const entry = await openEntry(tx, id);
    await close(tx, id);
    await audit(tx, {
      actorId,
      action: "submission.dismiss",
      entityType: "pull_request",
      entityId: `${entry.repoFullName}#${entry.prNumber}`,
    });
  });
}

/** Tries the usual rules again, say after the student linked GitHub. */
export function rematchUnmatched(db: Db, id: string) {
  return db.transaction(async (tx) => {
    const entry = await openEntry(tx, id);
    return applyPullRequest(tx, readSummary(entry.payloadSummary).pull, "rematch");
  });
}
