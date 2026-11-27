/** The waitlist, with double opt-in (SPEC §6.2). */
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { applicationsAreOpen } from "./cohort-state";
import type { Db } from "./db/queries/public";
import * as s from "./db/schema";
import { enqueueEmails } from "./email/outbox";

export const waitlistInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  cohortId: z.uuid().optional(),
});

/**
 * Records a signup and queues the confirmation email. The caller says the same thing
 * whatever happens here, so the response never reveals who has signed up.
 * Returns the ids of emails to send.
 */
export async function addToWaitlist(
  db: Db,
  input: z.infer<typeof waitlistInput>,
  now = new Date(),
) {
  const cohort = input.cohortId
    ? await db.query.cohorts.findFirst({
        columns: { id: true, name: true },
        where: eq(s.cohorts.id, input.cohortId),
      })
    : undefined;

  await db
    .insert(s.waitlistEmails)
    .values({ email: input.email, cohortId: cohort?.id ?? null })
    .onConflictDoNothing();
  const [row] = await db
    .select()
    .from(s.waitlistEmails)
    .where(
      and(
        eq(s.waitlistEmails.email, input.email),
        cohort ? eq(s.waitlistEmails.cohortId, cohort.id) : isNull(s.waitlistEmails.cohortId),
      ),
    );
  if (!row || (row.confirmedAt && !row.unsubscribedAt)) return [];

  // At most one confirmation per signup per hour, however often the form is sent.
  const hour = Math.floor(now.getTime() / 3_600_000);
  return enqueueEmails(db, [
    {
      dedupeKey: `waitlist-confirm:${row.id}:${hour}`,
      to: row.email,
      template: "waitlist-confirm",
      props: { waitlistId: row.id, cohortName: cohort?.name ?? null },
    },
  ]);
}

/** True if the signup exists. Confirming again changes nothing. */
export async function confirmWaitlist(db: Db, id: string, now = new Date()) {
  const [row] = await db.select().from(s.waitlistEmails).where(eq(s.waitlistEmails.id, id));
  if (!row) return false;
  if (!row.confirmedAt || row.unsubscribedAt) {
    await db
      .update(s.waitlistEmails)
      .set({ confirmedAt: row.confirmedAt ?? now, unsubscribedAt: null })
      .where(eq(s.waitlistEmails.id, id));
  }
  return true;
}

/** Unsubscribing covers every signup for that address, not just the one in the link. */
export async function unsubscribeWaitlist(db: Db, id: string, now = new Date()) {
  const [row] = await db
    .select({ email: s.waitlistEmails.email })
    .from(s.waitlistEmails)
    .where(eq(s.waitlistEmails.id, id));
  if (!row) return false;
  await db
    .update(s.waitlistEmails)
    .set({ unsubscribedAt: now })
    .where(and(eq(s.waitlistEmails.email, row.email), isNull(s.waitlistEmails.unsubscribedAt)));
  return true;
}

/**
 * Who hears that a class has opened: confirmed, still subscribed, and signed up for that
 * class or for no class in particular. One email per address.
 */
export async function announcementRecipients(db: Db, cohortId: string) {
  const rows = await db
    .select({ id: s.waitlistEmails.id, email: s.waitlistEmails.email })
    .from(s.waitlistEmails)
    .where(
      and(
        isNotNull(s.waitlistEmails.confirmedAt),
        isNull(s.waitlistEmails.unsubscribedAt),
        or(eq(s.waitlistEmails.cohortId, cohortId), isNull(s.waitlistEmails.cohortId)),
      ),
    );
  return [...new Map(rows.map((row) => [row.email, row])).values()];
}

export class AnnouncementError extends Error {}

/**
 * Queues "applications are open". Sending it again only reaches people who haven't had it,
 * such as those who confirmed since.
 */
export async function queueAnnouncement(db: Db, cohortId: string, now = new Date()) {
  const cohort = await db.query.cohorts.findFirst({ where: eq(s.cohorts.id, cohortId) });
  if (!cohort || !applicationsAreOpen(cohort, now)) {
    throw new AnnouncementError("Applications aren't open for that class.");
  }
  const recipients = await announcementRecipients(db, cohortId);
  return enqueueEmails(
    db,
    recipients.map((recipient) => ({
      dedupeKey: `applications-open:${cohortId}:${recipient.email}`,
      to: recipient.email,
      template: "applications-open",
      props: { waitlistId: recipient.id, cohortName: cohort.name },
    })),
  );
}
