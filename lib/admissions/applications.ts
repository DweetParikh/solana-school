/** What an applicant can do. The caller supplies the signed-in user's id, never the form. */
import { and, desc, eq } from "drizzle-orm";
import { applicationsAreOpen, type CohortTiming } from "../cohort-state";
import { getSettings, type Db } from "../db/queries/public";
import * as s from "../db/schema";
import { enqueueEmails } from "../email/outbox";
import {
  applicationSchema,
  checkDraft,
  type ApplicationErrors,
  type ApplicationValues,
} from "./fields";

export type ApplicationStatus = (typeof s.applicationStatus.enumValues)[number];

const cohortColumns = {
  id: s.cohorts.id,
  slug: s.cohorts.slug,
  name: s.cohorts.name,
  status: s.cohorts.status,
  startDate: s.cohorts.startDate,
  applicationsOpenAt: s.cohorts.applicationsOpenAt,
  applicationsCloseAt: s.cohorts.applicationsCloseAt,
};

/** Read fresh, not from the page cache: a deadline has to apply the moment it passes. */
export async function openCohorts(db: Db, now: Date) {
  const [rows, { pointers }] = await Promise.all([
    db.select(cohortColumns).from(s.cohorts).orderBy(desc(s.cohorts.year)),
    getSettings(db),
  ]);
  return (
    rows
      .filter((cohort) => applicationsAreOpen(cohort, now))
      // The class on the homepage comes first.
      .sort((a, b) => Number(b.slug === pointers.next) - Number(a.slug === pointers.next))
  );
}

/** Editable until the deadline, as long as there's no decision yet (SPEC §6.1). */
export function canEdit(status: ApplicationStatus, cohort: CohortTiming, now: Date) {
  const undecided = status === "draft" || status === "submitted" || status === "under_review";
  return undecided && applicationsAreOpen(cohort, now);
}

export async function getMyApplication(db: Db, userId: string, cohortId: string) {
  const [row] = await db
    .select()
    .from(s.applications)
    .where(and(eq(s.applications.userId, userId), eq(s.applications.cohortId, cohortId)));
  return row;
}

/** For the dashboard. No decision details or staff comments. */
export function listMyApplications(db: Db, userId: string) {
  return db
    .select({
      id: s.applications.id,
      status: s.applications.status,
      cohort: cohortColumns,
    })
    .from(s.applications)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.applications.cohortId))
    .where(eq(s.applications.userId, userId))
    .orderBy(desc(s.applications.createdAt));
}

export type SaveResult =
  | { ok: true; status: ApplicationStatus; emailIds: string[] }
  | { ok: false; message: string; errors?: ApplicationErrors };

const fail = (message: string, errors?: ApplicationErrors): SaveResult => ({
  ok: false,
  message,
  errors,
});

export function saveApplication(
  db: Db,
  {
    userId,
    cohortId,
    values,
    intent,
    now = new Date(),
  }: {
    userId: string;
    cohortId: string;
    values: ApplicationValues;
    intent: "draft" | "submit";
    now?: Date;
  },
) {
  return db.transaction(async (tx): Promise<SaveResult> => {
    const [cohort] = await tx
      .select(cohortColumns)
      .from(s.cohorts)
      .where(eq(s.cohorts.id, cohortId));
    if (!cohort || !applicationsAreOpen(cohort, now)) {
      return fail("Applications are closed for this class.");
    }

    const [github] = await tx
      .select({ username: s.accounts.username })
      .from(s.accounts)
      .where(and(eq(s.accounts.userId, userId), eq(s.accounts.provider, "github")));
    if (!github) return fail("Link your GitHub account before applying.");

    // Locked so a staff decision made at the same moment can't be overwritten.
    const [existing] = await tx
      .select()
      .from(s.applications)
      .where(and(eq(s.applications.userId, userId), eq(s.applications.cohortId, cohortId)))
      .for("update");
    if (existing && !canEdit(existing.status, cohort, now)) {
      return fail("This application has a decision, so it can't be changed.");
    }

    const alreadyIn = existing && existing.status !== "draft";
    const submitting = intent === "submit" && !alreadyIn;
    let answers: Record<string, unknown> = values;

    // Anything already submitted must stay complete.
    if (submitting || alreadyIn) {
      const parsed = applicationSchema.safeParse(values);
      if (!parsed.success) {
        const errors: ApplicationErrors = {};
        for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
        return fail("Check the highlighted answers.", errors);
      }
      answers = parsed.data;
    } else {
      const errors = checkDraft(values);
      if (Object.keys(errors).length > 0) return fail("Check the highlighted answers.", errors);
    }

    const status: ApplicationStatus = alreadyIn
      ? existing.status
      : submitting
        ? "submitted"
        : "draft";
    const record = {
      // The username comes from the linked account, so it can't be typed in.
      answers: { ...answers, githubUsername: github.username },
      status,
      submittedAt: submitting ? now : (existing?.submittedAt ?? null),
    };

    let id = existing?.id;
    if (id) {
      await tx.update(s.applications).set(record).where(eq(s.applications.id, id));
    } else {
      const [created] = await tx
        .insert(s.applications)
        .values({ ...record, userId, cohortId })
        .onConflictDoNothing()
        .returning({ id: s.applications.id });
      if (!created) return fail("This was saved somewhere else. Reload the page and try again.");
      id = created.id;
    }

    if (!submitting) return { ok: true, status, emailIds: [] };

    await tx.insert(s.auditLog).values({
      actorId: userId,
      action: "application.submit",
      entityType: "application",
      entityId: id,
    });
    const { name, email } = answers as { name: string; email: string };
    const emailIds = await enqueueEmails(tx, [
      {
        dedupeKey: `application-received:${id}`,
        to: email,
        template: "application-received",
        props: { name, cohortName: cohort.name },
      },
    ]);
    return { ok: true, status, emailIds };
  });
}
