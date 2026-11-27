/**
 * Assignments as a student sees them: published ones in classes they have a place in,
 * with only their own submission and feedback (SPEC §7).
 */
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

const columns = {
  id: s.assignments.id,
  slug: s.assignments.slug,
  title: s.assignments.title,
  brief: s.assignments.brief,
  repo: s.assignments.repoFullName,
  templateRepo: s.assignments.templateRepo,
  dueAt: s.assignments.dueAt,
  dueTimezone: s.assignments.dueTimezone,
  required: s.assignments.required,
  points: s.assignments.points,
  cohort: s.cohorts.name,
  submissionId: s.submissions.id,
  submissionStatus: s.submissions.status,
  prUrl: s.submissions.prUrl,
  prTitle: s.submissions.prTitle,
  prNumber: s.submissions.prNumber,
  mergedAt: s.submissions.mergedAt,
};

const mine = (db: Db, userId: string, assignmentId?: string) =>
  db
    .select(columns)
    .from(s.cohortMembers)
    .innerJoin(s.assignments, eq(s.assignments.cohortId, s.cohortMembers.cohortId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
    .leftJoin(
      s.submissions,
      and(eq(s.submissions.assignmentId, s.assignments.id), eq(s.submissions.userId, userId)),
    )
    .where(
      and(
        eq(s.cohortMembers.userId, userId),
        eq(s.cohortMembers.role, "student"),
        ne(s.cohortMembers.status, "dropped"),
        eq(s.assignments.published, true),
        assignmentId ? eq(s.assignments.id, assignmentId) : undefined,
      ),
    )
    // Soonest due first; ones without a date last.
    .orderBy(sql`${s.assignments.dueAt} asc nulls last`, asc(s.assignments.title));

export const listAssignmentsFor = (db: Db, userId: string) => mine(db, userId);

export function getFeedback(db: Db, submissionId: string) {
  return db
    .select({
      id: s.submissionFeedback.id,
      kind: s.submissionFeedback.kind,
      body: s.submissionFeedback.body,
      createdAt: s.submissionFeedback.createdAt,
      author: s.users.name,
    })
    .from(s.submissionFeedback)
    .leftJoin(s.users, eq(s.users.id, s.submissionFeedback.authorId))
    .where(eq(s.submissionFeedback.submissionId, submissionId))
    .orderBy(desc(s.submissionFeedback.createdAt));
}

/** Null both for "doesn't exist" and "isn't yours to see". */
export async function getAssignmentFor(db: Db, userId: string, assignmentId: string) {
  const [assignment] = await mine(db, userId, assignmentId);
  if (!assignment) return null;
  const feedback = assignment.submissionId ? await getFeedback(db, assignment.submissionId) : [];
  return { ...assignment, feedback };
}
