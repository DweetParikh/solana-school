/**
 * The staff review queue. Drafts are private to the applicant, so nothing here can see
 * or change one. Callers check the staff role: TAs may read and comment, only mentors
 * decide (SPEC §3).
 */
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { enqueueEmails } from "../email/outbox";
import type { ApplicationStatus } from "./applications";

export const decisions = ["accepted", "waitlisted", "rejected"] as const;
export type Decision = (typeof decisions)[number];

export const reviewStatuses = ["submitted", "under_review", ...decisions] as const;

const templates = {
  accepted: "application-accepted",
  waitlisted: "application-waitlisted",
  rejected: "application-rejected",
} as const;

const listColumns = {
  id: s.applications.id,
  status: s.applications.status,
  answers: s.applications.answers,
  submittedAt: s.applications.submittedAt,
  decidedAt: s.applications.decidedAt,
  cohortId: s.cohorts.id,
  cohortName: s.cohorts.name,
};

export function listForReview(
  db: Db,
  { cohortId, status }: { cohortId?: string; status?: ApplicationStatus } = {},
) {
  return (
    db
      .select(listColumns)
      .from(s.applications)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.applications.cohortId))
      .where(
        and(
          ne(s.applications.status, "draft"),
          cohortId ? eq(s.applications.cohortId, cohortId) : undefined,
          status ? eq(s.applications.status, status) : undefined,
        ),
      )
      // Longest waiting first.
      .orderBy(asc(s.applications.submittedAt), asc(s.applications.createdAt))
  );
}

export async function getForReview(db: Db, id: string) {
  const [application] = await db
    .select({ ...listColumns, decidedByName: s.users.name })
    .from(s.applications)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.applications.cohortId))
    .leftJoin(s.users, eq(s.users.id, s.applications.decidedBy))
    .where(and(eq(s.applications.id, id), ne(s.applications.status, "draft")));
  if (!application) return null;
  const comments = await db
    .select({
      id: s.applicationComments.id,
      body: s.applicationComments.body,
      createdAt: s.applicationComments.createdAt,
      author: s.users.name,
    })
    .from(s.applicationComments)
    .leftJoin(s.users, eq(s.users.id, s.applicationComments.authorId))
    .where(eq(s.applicationComments.applicationId, id))
    .orderBy(desc(s.applicationComments.createdAt));
  return { ...application, comments };
}

export class ReviewError extends Error {}

/** Locks the row, so two reviewers can't act on the same state at once. */
async function lockSubmitted(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(s.applications)
    .where(and(eq(s.applications.id, id), ne(s.applications.status, "draft")))
    .for("update");
  if (!row) throw new ReviewError("That application doesn't exist.");
  return row;
}

export async function addComment(db: Db, id: string, authorId: string, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) {
    throw new ReviewError("Write a comment of up to 2000 characters.");
  }
  await db.transaction(async (tx) => {
    await lockSubmitted(tx, id);
    await tx.insert(s.applicationComments).values({ applicationId: id, authorId, body: text });
    await audit(tx, {
      actorId: authorId,
      action: "application.comment",
      entityType: "application",
      entityId: id,
    });
  });
}

export function markUnderReview(db: Db, id: string, actorId: string) {
  return db.transaction(async (tx) => {
    const application = await lockSubmitted(tx, id);
    if (application.status !== "submitted") {
      throw new ReviewError("Only a new application can be marked as under review.");
    }
    await tx
      .update(s.applications)
      .set({ status: "under_review" })
      .where(eq(s.applications.id, id));
    await audit(tx, {
      actorId,
      action: "application.review",
      entityType: "application",
      entityId: id,
    });
  });
}

/**
 * Accept, waitlist or reject. Accepting adds the person to the class; changing an
 * acceptance marks that place as dropped. Returns the decision email to send.
 */
export function decide(db: Db, id: string, decision: Decision, actorId: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const application = await lockSubmitted(tx, id);
    // Also what makes a double click harmless: one decision, one email.
    if (application.status === decision) {
      throw new ReviewError(`This application is already ${decision}.`);
    }

    const { userId, cohortId } = application;
    const membership = and(
      eq(s.cohortMembers.cohortId, cohortId),
      eq(s.cohortMembers.userId, userId),
    );
    const [member] = await tx.select().from(s.cohortMembers).where(membership);
    if (member?.status === "graduated") {
      throw new ReviewError("This person has graduated from the class, so this can't change.");
    }

    await tx
      .update(s.applications)
      .set({ status: decision, decidedBy: actorId, decidedAt: now })
      .where(eq(s.applications.id, id));

    if (decision === "accepted") {
      if (!member) {
        await tx.insert(s.cohortMembers).values({ cohortId, userId, role: "student" });
      } else if (member.status === "dropped") {
        // Keeps their role: accepting never demotes a TA or host.
        await tx.update(s.cohortMembers).set({ status: "active" }).where(membership);
      }
    } else if (application.status === "accepted" && member?.role === "student") {
      await tx.update(s.cohortMembers).set({ status: "dropped" }).where(membership);
    }

    await audit(tx, {
      actorId,
      action: "application.decide",
      entityType: "application",
      entityId: id,
      diff: { status: { from: application.status, to: decision } },
    });

    const [cohort] = await tx
      .select({ name: s.cohorts.name })
      .from(s.cohorts)
      .where(eq(s.cohorts.id, cohortId));
    const { name, email } = application.answers as { name: string; email: string };
    return enqueueEmails(tx, [
      {
        dedupeKey: `application-decision:${id}:${now.getTime()}`,
        to: email,
        template: templates[decision],
        props: { name, cohortName: cohort!.name },
      },
    ]);
  });
}
