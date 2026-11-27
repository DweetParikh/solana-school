/** What the staff review queue shows. Callers check the staff role. */
import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { getFeedback } from "../coursework/assignments";
import { combineCi } from "./events";

export type SubmissionStatus = (typeof s.submissionStatus.enumValues)[number];

const columns = {
  id: s.submissions.id,
  status: s.submissions.status,
  userId: s.submissions.userId,
  student: s.users.name,
  assignmentId: s.assignments.id,
  assignment: s.assignments.title,
  points: s.assignments.points,
  cohort: s.cohorts.name,
  repo: s.submissions.repoFullName,
  prNumber: s.submissions.prNumber,
  prUrl: s.submissions.prUrl,
  prTitle: s.submissions.prTitle,
  prAuthor: s.submissions.prAuthor,
  headSha: s.submissions.headSha,
  mergedAt: s.submissions.mergedAt,
  ciSuites: s.submissions.ciSuites,
  updatedAt: s.submissions.prUpdatedAt,
};

const query = (db: Db) =>
  db
    .select(columns)
    .from(s.submissions)
    .innerJoin(s.users, eq(s.users.id, s.submissions.userId))
    .innerJoin(s.assignments, eq(s.assignments.id, s.submissions.assignmentId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.assignments.cohortId));

const withCi = <T extends { ciSuites: Record<string, "success" | "failure" | "pending"> }>({
  ciSuites,
  ...row
}: T) => ({ ...row, ci: combineCi(Object.values(ciSuites)) });

export async function listSubmissions(db: Db, status?: SubmissionStatus) {
  const rows = await query(db)
    .where(status ? eq(s.submissions.status, status) : undefined)
    // The longest-waiting work first; otherwise the newest.
    .orderBy(
      status === "pending_review"
        ? asc(s.submissions.prUpdatedAt)
        : desc(s.submissions.prUpdatedAt),
    )
    .limit(200);
  return rows.map(withCi);
}

export async function getSubmission(db: Db, id: string) {
  const [row] = await query(db).where(eq(s.submissions.id, id));
  return row ? { ...withCi(row), feedback: await getFeedback(db, id) } : null;
}
