/** Receiving and processing GitHub webhooks: verify, store once, then apply (SPEC §6.5). */
import { Webhooks } from "@octokit/webhooks";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { readCheckSuite, readPullRequest, readReview } from "./events";
import { applyCheckSuite, applyPullRequest, applyReview, type Applied } from "./submissions";

const handled = ["pull_request", "pull_request_review", "check_suite"];

export type Delivery = {
  rawBody: string;
  signature: string | null;
  deliveryId: string | null;
  event: string | null;
};

export type Received = {
  status: 200 | 202 | 400 | 401;
  message: string;
  /** A stored event that still needs processing. */
  eventId?: string;
};

export async function receiveDelivery(
  db: Db,
  { rawBody, signature, deliveryId, event }: Delivery,
  { secret, installationId }: { secret: string; installationId?: string },
): Promise<Received> {
  // Nothing is read or stored until the signature proves GitHub sent it.
  if (!signature || !(await new Webhooks({ secret }).verify(rawBody, signature))) {
    return { status: 401, message: "Bad signature" };
  }
  if (!deliveryId || !event) return { status: 400, message: "Missing GitHub headers" };
  if (!handled.includes(event)) return { status: 200, message: "Ignored" };

  let payload: { installation?: { id?: unknown } };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    // The usual cause: the webhook's content type isn't set to JSON.
    return { status: 400, message: "Send the webhook as application/json" };
  }
  if (installationId && String(payload?.installation?.id) !== installationId) {
    return { status: 200, message: "Ignored: a different installation" };
  }

  const [created] = await db
    .insert(s.webhookEvents)
    .values({ source: "github", deliveryId, eventType: event, payload })
    .onConflictDoNothing({ target: s.webhookEvents.deliveryId })
    .returning({ id: s.webhookEvents.id });
  if (created) return { status: 202, message: "Accepted", eventId: created.id };

  const [existing] = await db
    .select({ id: s.webhookEvents.id, processedAt: s.webhookEvents.processedAt })
    .from(s.webhookEvents)
    .where(eq(s.webhookEvents.deliveryId, deliveryId));
  // Redelivering one that failed is how it gets another try.
  return existing && !existing.processedAt
    ? { status: 202, message: "Retrying", eventId: existing.id }
    : { status: 200, message: "Already processed" };
}

function apply(db: Db, event: string, payload: unknown, now: Date): Promise<Applied> {
  if (event === "pull_request") {
    const { action, pull } = readPullRequest(payload);
    return pull
      ? applyPullRequest(db, pull, action)
      : Promise.resolve({ outcome: "The author's account no longer exists", emailIds: [] });
  }
  if (event === "pull_request_review") return applyReview(db, readReview(payload), now);
  return applyCheckSuite(db, readCheckSuite(payload));
}

/** Applies a stored event exactly once. Throws (after recording why) if it fails. */
export async function processDelivery(db: Db, id: string, now = new Date()): Promise<Applied> {
  try {
    return await db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(s.webhookEvents)
        .where(eq(s.webhookEvents.id, id))
        .for("update");
      if (!event || event.processedAt) return { outcome: "Already processed", emailIds: [] };
      const applied = await apply(tx, event.eventType, event.payload, now);
      await tx
        .update(s.webhookEvents)
        .set({ processedAt: now, outcome: applied.outcome, error: null })
        .where(eq(s.webhookEvents.id, id));
      return applied;
    });
  } catch (error) {
    // Database errors can quote row values, so only the kind of error is kept.
    const reason = error instanceof Error ? error.name : "Unknown error";
    await db.update(s.webhookEvents).set({ error: reason }).where(eq(s.webhookEvents.id, id));
    throw error;
  }
}

/** Oldest first, so a retry applies them in the order they came. */
export async function unprocessedEventIds(db: Db, limit = 25) {
  const rows = await db
    .select({ id: s.webhookEvents.id })
    .from(s.webhookEvents)
    .where(and(eq(s.webhookEvents.source, "github"), isNull(s.webhookEvents.processedAt)))
    .orderBy(s.webhookEvents.createdAt)
    .limit(limit);
  return rows.map((row) => row.id);
}

export function recentEvents(db: Db, limit = 15) {
  return db
    .select({
      id: s.webhookEvents.id,
      eventType: s.webhookEvents.eventType,
      outcome: s.webhookEvents.outcome,
      error: s.webhookEvents.error,
      processedAt: s.webhookEvents.processedAt,
      createdAt: s.webhookEvents.createdAt,
    })
    .from(s.webhookEvents)
    .where(eq(s.webhookEvents.source, "github"))
    .orderBy(desc(s.webhookEvents.createdAt))
    .limit(limit);
}
