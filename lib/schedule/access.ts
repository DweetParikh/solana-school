/**
 * Who may join and check in. The Meet link is read from the database only after every
 * check has passed, and is never part of any other result (SPEC §6.3).
 */
import { and, asc, eq, gt, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { setAttendancePoints } from "../rewards/points";
import { liveWindow, windowState } from "./time";

type Membership = { role: string; status: string };

/** A place in this class: anyone on it who hasn't dropped out. */
export async function getMembership(db: Db, userId: string, cohortId: string) {
  const [row] = await db
    .select({ role: s.cohortMembers.role, status: s.cohortMembers.status })
    .from(s.cohortMembers)
    .where(
      and(
        eq(s.cohortMembers.userId, userId),
        eq(s.cohortMembers.cohortId, cohortId),
        ne(s.cohortMembers.status, "dropped"),
      ),
    );
  return row;
}

/** Only current students check in; hosts and TAs don't have attendance. */
export const canCheckIn = (membership: Membership | undefined) =>
  membership?.role === "student" && membership.status === "active";

async function findSession(db: Db, sessionId: string) {
  const [session] = await db
    .select({
      id: s.classSessions.id,
      cohortId: s.classSessions.cohortId,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
    })
    .from(s.classSessions)
    .where(eq(s.classSessions.id, sessionId));
  return session;
}

export type JoinResult =
  | { ok: true; url: string }
  | { ok: false; reason: "students_only" | "not_yet" | "ended" | "no_link" };

export async function resolveJoinLink(
  db: Db,
  {
    userId,
    sessionId,
    verifiedStaff = false,
    now = new Date(),
  }: {
    userId: string;
    sessionId: string;
    /** Signed in to the staff area, second step included. */
    verifiedStaff?: boolean;
    now?: Date;
  },
): Promise<JoinResult> {
  const session = await findSession(db, sessionId);
  // A made-up id gets the same answer, so it reveals nothing.
  const allowed = session && (verifiedStaff || (await getMembership(db, userId, session.cohortId)));
  if (!session || !allowed) return { ok: false, reason: "students_only" };

  const state = windowState(session, now);
  if (state !== "open") return { ok: false, reason: state };

  const [row] = await db
    .select({ url: s.classSessions.meetUrl })
    .from(s.classSessions)
    .where(eq(s.classSessions.id, sessionId));
  return row?.url ? { ok: true, url: row.url } : { ok: false, reason: "no_link" };
}

export type CheckInResult = "checked_in" | "already" | "students_only" | "not_yet" | "ended";

/** Records the student's own attendance. It never replaces a mark that's already there. */
export async function checkIn(
  db: Db,
  { userId, sessionId, now = new Date() }: { userId: string; sessionId: string; now?: Date },
): Promise<CheckInResult> {
  const session = await findSession(db, sessionId);
  if (!session || !canCheckIn(await getMembership(db, userId, session.cohortId))) {
    return "students_only";
  }
  const state = windowState(session, now);
  if (state !== "open") return state;
  return db.transaction(async (tx) => {
    const created = await tx
      .insert(s.attendance)
      .values({ sessionId, userId, status: "present", method: "self", checkedInAt: now })
      .onConflictDoNothing()
      .returning({ id: s.attendance.id });
    if (created.length === 0) return "already" as const;
    await setAttendancePoints(tx, {
      userId,
      sessionId,
      cohortId: session.cohortId,
      present: true,
    });
    return "checked_in" as const;
  });
}

/** The viewer's own marks, by session id. */
export async function myAttendance(db: Db, userId: string, sessionIds: string[]) {
  if (sessionIds.length === 0) return new Map<string, "present" | "absent" | "excused">();
  const rows = await db
    .select({ sessionId: s.attendance.sessionId, status: s.attendance.status })
    .from(s.attendance)
    .where(and(eq(s.attendance.userId, userId), inArray(s.attendance.sessionId, sessionIds)));
  return new Map(rows.map((row) => [row.sessionId, row.status]));
}

/** The live or next session across the classes this person has a place in. No Meet link. */
export async function nextSessionFor(db: Db, userId: string, now = new Date()) {
  const rows = await db
    .select({
      id: s.classSessions.id,
      cohortName: s.cohorts.name,
      week: s.classSessions.week,
      title: s.classSessions.title,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
      isDemoDay: s.classSessions.isDemoDay,
      role: s.cohortMembers.role,
      status: s.cohortMembers.status,
    })
    .from(s.cohortMembers)
    .innerJoin(s.classSessions, eq(s.classSessions.cohortId, s.cohortMembers.cohortId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
    .where(
      and(
        eq(s.cohortMembers.userId, userId),
        ne(s.cohortMembers.status, "dropped"),
        // A session lasts well under a day, so nothing older can still be running.
        gt(s.classSessions.startsAt, new Date(now.getTime() - 86_400_000)),
      ),
    )
    .orderBy(asc(s.classSessions.startsAt));
  return rows.find((row) => liveWindow(row).closes >= now) ?? null;
}
