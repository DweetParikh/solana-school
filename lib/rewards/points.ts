/** Points (SPEC §6.7). Assignment points are awarded where work is approved. */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

/** The spec gives no figure. Past attendance was given the same in migration 0005. */
export const ATTENDANCE_POINTS = 5;

/**
 * Makes the ledger agree with a student's attendance mark: points while they're marked
 * present, none otherwise. Safe to call any number of times.
 */
export async function setAttendancePoints(
  db: Db,
  {
    userId,
    sessionId,
    cohortId,
    present,
  }: { userId: string; sessionId: string; cohortId: string; present: boolean },
) {
  if (!present) {
    await db
      .delete(s.pointsLedger)
      .where(
        and(
          eq(s.pointsLedger.userId, userId),
          eq(s.pointsLedger.refType, "attendance"),
          eq(s.pointsLedger.refId, sessionId),
        ),
      );
    return;
  }
  await db
    .insert(s.pointsLedger)
    .values({
      userId,
      cohortId,
      amount: ATTENDANCE_POINTS,
      reason: "Attended a live session",
      refType: "attendance",
      refId: sessionId,
    })
    .onConflictDoNothing();
}
