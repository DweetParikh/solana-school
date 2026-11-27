/**
 * Points and badges per class (SPEC §6.7). Someone who opted out keeps their rank, but
 * their name and badges never leave the server for anyone else.
 */
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { studentPlaces } from "../coursework/places";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

export const ANONYMOUS = "Anonymous builder";

/** Null unless the viewer is a student of the class. */
export async function leaderboard(db: Db, viewerId: string, cohortId: string) {
  const places = await studentPlaces(db, viewerId);
  if (!places.some((place) => place.cohortId === cohortId)) return null;

  const [students, totals, badges] = await Promise.all([
    db
      .select({ userId: s.users.id, name: s.users.name, optOut: s.users.leaderboardOptOut })
      .from(s.cohortMembers)
      .innerJoin(s.users, eq(s.users.id, s.cohortMembers.userId))
      .where(
        and(
          eq(s.cohortMembers.cohortId, cohortId),
          eq(s.cohortMembers.role, "student"),
          ne(s.cohortMembers.status, "dropped"),
        ),
      ),
    db
      .select({
        userId: s.pointsLedger.userId,
        points: sql<number>`sum(${s.pointsLedger.amount})::int`,
      })
      .from(s.pointsLedger)
      .where(eq(s.pointsLedger.cohortId, cohortId))
      .groupBy(s.pointsLedger.userId),
    db
      .select({ userId: s.userBadges.userId, name: s.badges.name })
      .from(s.userBadges)
      .innerJoin(s.badges, eq(s.badges.id, s.userBadges.badgeId))
      .where(eq(s.userBadges.cohortId, cohortId)),
  ]);
  const pointsOf = new Map(totals.map((row) => [row.userId, row.points]));

  const rows = students
    .map((student) => {
      const isMe = student.userId === viewerId;
      const hidden = student.optOut && !isMe;
      return {
        isMe,
        name: hidden ? ANONYMOUS : student.name || "Unnamed builder",
        points: pointsOf.get(student.userId) ?? 0,
        badges: hidden
          ? []
          : badges.filter((badge) => badge.userId === student.userId).map((badge) => badge.name),
      };
    })
    // Ties are ordered by the name shown, so the order gives no hint about hidden ones.
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

  // Equal points share a rank: 1, 2, 2, 4.
  return rows.map((row) => ({
    ...row,
    rank: 1 + rows.filter((other) => other.points > row.points).length,
  }));
}

export async function isListedAnonymously(db: Db, userId: string) {
  const [user] = await db
    .select({ optOut: s.users.leaderboardOptOut })
    .from(s.users)
    .where(eq(s.users.id, userId));
  return user?.optOut ?? false;
}

export async function setLeaderboardOptOut(db: Db, userId: string, optOut: boolean) {
  await db.update(s.users).set({ leaderboardOptOut: optOut }).where(eq(s.users.id, userId));
}

export function myBadges(db: Db, userId: string) {
  return db
    .select({
      id: s.userBadges.id,
      name: s.badges.name,
      description: s.badges.description,
      cohort: s.cohorts.name,
    })
    .from(s.userBadges)
    .innerJoin(s.badges, eq(s.badges.id, s.userBadges.badgeId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.userBadges.cohortId))
    .where(eq(s.userBadges.userId, userId))
    .orderBy(desc(s.userBadges.createdAt));
}
