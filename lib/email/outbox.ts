/** Queuing and delivering email. Queue inside the same transaction as the change it reports. */
import { render } from "@react-email/render";
import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import type { Sender } from "./sender";
import { buildEmail, type EmailContext, type EmailPropsFor, type TemplateName } from "./templates";

export type NewEmail<T extends TemplateName = TemplateName> = {
  dedupeKey: string;
  to: string;
  template: T;
  props: EmailPropsFor<T>;
};

/** Returns the ids of newly queued emails. A repeated `dedupeKey` is ignored. */
export async function enqueueEmails(db: Db, emails: NewEmail[]) {
  const ids: string[] = [];
  // In chunks, so a large announcement stays within the database's parameter limit.
  for (let start = 0; start < emails.length; start += 500) {
    const rows = await db
      .insert(s.emailOutbox)
      .values(
        emails.slice(start, start + 500).map(({ dedupeKey, to, template, props }) => ({
          dedupeKey,
          toEmail: to,
          template,
          props,
        })),
      )
      .onConflictDoNothing({ target: s.emailOutbox.dedupeKey })
      .returning({ id: s.emailOutbox.id });
    ids.push(...rows.map((row) => row.id));
  }
  return ids;
}

/** A send that never finished (say the server stopped) may be tried again after this. */
const STUCK_AFTER_MS = 5 * 60 * 1000;

const sendable = (now: Date) =>
  or(
    inArray(s.emailOutbox.status, ["queued", "failed"]),
    and(
      eq(s.emailOutbox.status, "sending"),
      lt(s.emailOutbox.updatedAt, new Date(now.getTime() - STUCK_AFTER_MS)),
    ),
  );

/** Someone may have unsubscribed between the email being queued and sent. */
async function stillWanted(db: Db, template: string, props: Record<string, unknown>) {
  if (template !== "applications-open" && template !== "waitlist-confirm") return true;
  const [row] = await db
    .select({
      confirmedAt: s.waitlistEmails.confirmedAt,
      unsubscribedAt: s.waitlistEmails.unsubscribedAt,
    })
    .from(s.waitlistEmails)
    .where(eq(s.waitlistEmails.id, String(props.waitlistId)));
  if (!row) return false;
  return template === "waitlist-confirm" || Boolean(row.confirmedAt && !row.unsubscribedAt);
}

export type DeliveryResult = "sent" | "logged" | "cancelled" | "skipped";

/**
 * Sends one queued email. Claiming the row first means two workers can't both send it.
 * Throws if sending fails (after recording why), so a job runner will retry.
 */
export async function deliverEmail(
  db: Db,
  id: string,
  sender: Sender,
  context: Omit<EmailContext, "queuedAt">,
  now = new Date(),
): Promise<DeliveryResult> {
  const [email] = await db
    .update(s.emailOutbox)
    .set({ status: "sending", attempts: sql`${s.emailOutbox.attempts} + 1`, updatedAt: now })
    .where(and(eq(s.emailOutbox.id, id), sendable(now)))
    .returning();
  if (!email) return "skipped";

  const finish = (values: Partial<typeof s.emailOutbox.$inferInsert>) =>
    db.update(s.emailOutbox).set(values).where(eq(s.emailOutbox.id, id));

  try {
    if (!(await stillWanted(db, email.template, email.props))) {
      await finish({ status: "cancelled", error: null });
      return "cancelled";
    }
    if (!context.secret) throw new Error("AUTH_SECRET is needed to sign email links.");
    const { react, subject, headers } = buildEmail(email.template, email.props, {
      ...context,
      queuedAt: email.createdAt,
    });
    const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
    await sender.send({
      to: email.toEmail,
      subject,
      html,
      text,
      headers,
      idempotencyKey: email.id,
    });
    const status = sender.kind === "terminal" ? "logged" : "sent";
    await finish({ status, sentAt: now, error: null });
    return status;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await finish({ status: "failed", error: message.slice(0, 300) });
    throw error;
  }
}

/** Oldest unsent or failed emails first. */
export async function pendingEmailIds(db: Db, limit: number, now = new Date()) {
  const rows = await db
    .select({ id: s.emailOutbox.id })
    .from(s.emailOutbox)
    .where(sendable(now))
    .orderBy(asc(s.emailOutbox.attempts), asc(s.emailOutbox.createdAt))
    .limit(limit);
  return rows.map((row) => row.id);
}

export async function emailCounts(db: Db) {
  const rows = await db
    .select({ status: s.emailOutbox.status, count: sql<number>`count(*)::int` })
    .from(s.emailOutbox)
    .groupBy(s.emailOutbox.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count])) as Partial<
    Record<(typeof s.emailStatus.enumValues)[number], number>
  >;
}

export function recentEmails(db: Db, limit = 100) {
  return db
    .select({
      id: s.emailOutbox.id,
      to: s.emailOutbox.toEmail,
      template: s.emailOutbox.template,
      status: s.emailOutbox.status,
      attempts: s.emailOutbox.attempts,
      error: s.emailOutbox.error,
      createdAt: s.emailOutbox.createdAt,
    })
    .from(s.emailOutbox)
    .orderBy(desc(s.emailOutbox.createdAt))
    .limit(limit);
}
