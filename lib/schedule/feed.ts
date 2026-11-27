/**
 * Calendar feeds. Calendar apps can't sign in, so each student's private feed is opened
 * by a secret link: signed, and cancelled by raising their `calendar_version`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { buildCalendar } from "./ics";

const sign = (secret: string, body: string) =>
  createHmac("sha256", secret).update(`calendar-feed\n${body}`).digest("base64url");

export function createCalendarToken(secret: string, userId: string, version: number) {
  const body = `${userId}.${version}`;
  return `${body}.${sign(secret, body)}`;
}

export async function calendarTokenFor(db: Db, secret: string, userId: string) {
  const [user] = await db
    .select({ version: s.users.calendarVersion })
    .from(s.users)
    .where(eq(s.users.id, userId));
  return user ? createCalendarToken(secret, userId, user.version) : null;
}

/** The owner of a token that is genuine and hasn't been reset; otherwise null. */
export async function readCalendarToken(db: Db, secret: string, token: string) {
  if (token.length > 200) return null;
  const [userId, version, signature, ...rest] = token.split(".");
  if (!userId || !version || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(secret, `${userId}.${version}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const [user] = await db
    .select({ version: s.users.calendarVersion })
    .from(s.users)
    .where(eq(s.users.id, userId));
  return user && String(user.version) === version ? userId : null;
}

export async function resetCalendarToken(db: Db, userId: string) {
  await db
    .update(s.users)
    .set({ calendarVersion: sql`${s.users.calendarVersion} + 1` })
    .where(eq(s.users.id, userId));
  await audit(db, {
    actorId: userId,
    action: "calendar.reset",
    entityType: "user",
    entityId: userId,
  });
}

/**
 * Every session of the classes this person has a place in, with Meet links. Membership
 * is read on each request, so dropping someone also empties their feed.
 */
export async function privateCalendar(db: Db, userId: string, now = new Date()) {
  const rows = await db
    .select({
      id: s.classSessions.id,
      title: s.classSessions.title,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
      summary: s.classSessions.summary,
      meetUrl: s.classSessions.meetUrl,
      cohort: s.cohorts.name,
    })
    .from(s.cohortMembers)
    .innerJoin(s.classSessions, eq(s.classSessions.cohortId, s.cohortMembers.cohortId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
    .where(and(eq(s.cohortMembers.userId, userId), ne(s.cohortMembers.status, "dropped")))
    .orderBy(asc(s.classSessions.startsAt));

  return buildCalendar(
    "Solana School (my classes)",
    rows.map((row) => ({
      id: row.id,
      title: `${row.cohort}: ${row.title}`,
      startsAt: row.startsAt,
      durationMin: row.durationMin,
      description: [row.summary, row.meetUrl && `Join: ${row.meetUrl}`]
        .filter(Boolean)
        .join("\n\n"),
      location: row.meetUrl ?? undefined,
    })),
    now,
  );
}
