/** Marking students graduated, which makes them alumni (SPEC §6.6). Mentors only. */
import { and, eq } from "drizzle-orm";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

export class GraduationError extends Error {}

export function setGraduated(
  db: Db,
  {
    cohortId,
    userId,
    graduated,
    actorId,
    now = new Date(),
  }: { cohortId: string; userId: string; graduated: boolean; actorId: string; now?: Date },
) {
  return db.transaction(async (tx) => {
    const place = and(
      eq(s.cohortMembers.cohortId, cohortId),
      eq(s.cohortMembers.userId, userId),
      eq(s.cohortMembers.role, "student"),
    );
    const [member] = await tx.select().from(s.cohortMembers).where(place).for("update");
    if (!member || member.status === "dropped") {
      throw new GraduationError("That person isn't a student of this class.");
    }
    const status = graduated ? "graduated" : "active";
    if (member.status === status) {
      throw new GraduationError(
        graduated ? "They've already graduated." : "They haven't graduated.",
      );
    }
    await tx
      .update(s.cohortMembers)
      .set({ status, graduatedAt: graduated ? now : null })
      .where(place);
    await audit(tx, {
      actorId,
      action: graduated ? "student.graduate" : "student.ungraduate",
      entityType: "user",
      entityId: userId,
      diff: { cohortId, status: { from: member.status, to: status } },
    });
  });
}
