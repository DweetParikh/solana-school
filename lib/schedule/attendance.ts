/** Rosters, TA marks and the attendance percentage (SPEC §6.4). */
import { and, asc, eq, inArray } from "drizzle-orm";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { setAttendancePoints } from "../rewards/points";
import { liveWindow, type SessionTiming } from "./time";

export const attendanceStatuses = s.attendanceStatus.enumValues;
export type AttendanceStatus = (typeof attendanceStatuses)[number];

/**
 * Present out of the sessions that have finished, leaving excused ones out. A finished
 * session with no mark counts as missed. Rounded down, so nobody is rounded up past a
 * certificate threshold. Null until there is something to count.
 */
export function summarise(
  sessions: (SessionTiming & { id: string; isDemoDay: boolean })[],
  marks: Map<string, AttendanceStatus>,
  now: Date,
) {
  const finished = sessions.filter((session) => liveWindow(session).closes < now);
  const of = (status: AttendanceStatus) =>
    finished.filter((session) => marks.get(session.id) === status).length;
  const attended = of("present");
  const counted = finished.length - of("excused");
  return {
    attended,
    counted,
    percent: counted > 0 ? Math.floor((attended / counted) * 100) : null,
    attendedDemoDay: sessions.some(
      (session) => session.isDemoDay && marks.get(session.id) === "present",
    ),
  };
}

async function sessionWithCohort(db: Db, sessionId: string) {
  const [row] = await db
    .select({
      id: s.classSessions.id,
      title: s.classSessions.title,
      cohortId: s.classSessions.cohortId,
      cohortName: s.cohorts.name,
      threshold: s.cohorts.attendanceThreshold,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
      timezone: s.classSessions.timezone,
      isDemoDay: s.classSessions.isDemoDay,
    })
    .from(s.classSessions)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.classSessions.cohortId))
    .where(eq(s.classSessions.id, sessionId));
  return row;
}

/** Everyone who is or was a student of the class, with their mark for this session. */
export async function getRoster(db: Db, sessionId: string, now = new Date()) {
  const session = await sessionWithCohort(db, sessionId);
  if (!session) return null;
  const students = await db
    .select({ userId: s.users.id, name: s.users.name })
    .from(s.cohortMembers)
    .innerJoin(s.users, eq(s.users.id, s.cohortMembers.userId))
    .where(
      and(
        eq(s.cohortMembers.cohortId, session.cohortId),
        eq(s.cohortMembers.role, "student"),
        inArray(s.cohortMembers.status, ["active", "graduated"]),
      ),
    )
    .orderBy(asc(s.users.name), asc(s.users.id));

  const sessions = await db
    .select({
      id: s.classSessions.id,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
      isDemoDay: s.classSessions.isDemoDay,
    })
    .from(s.classSessions)
    .where(eq(s.classSessions.cohortId, session.cohortId));
  const records =
    students.length > 0
      ? await db
          .select()
          .from(s.attendance)
          .where(
            inArray(
              s.attendance.sessionId,
              sessions.map((item) => item.id),
            ),
          )
      : [];
  // GitHub names help tell apart students with the same display name.
  const handles =
    students.length > 0
      ? await db
          .select({ userId: s.accounts.userId, username: s.accounts.username })
          .from(s.accounts)
          .where(
            and(
              eq(s.accounts.provider, "github"),
              inArray(
                s.accounts.userId,
                students.map((student) => student.userId),
              ),
            ),
          )
      : [];

  return {
    session,
    students: students.map((student) => {
      const mine = records.filter((record) => record.userId === student.userId);
      const record = mine.find((item) => item.sessionId === sessionId);
      return {
        ...student,
        github: handles.find((handle) => handle.userId === student.userId)?.username ?? null,
        status: record?.status ?? null,
        method: record?.method ?? null,
        checkedInAt: record?.checkedInAt ?? null,
        summary: summarise(sessions, new Map(mine.map((m) => [m.sessionId, m.status])), now),
      };
    }),
  };
}

export class AttendanceError extends Error {}

export type Mark = { userId: string; status: AttendanceStatus | null };

/** A TA's marks. `null` removes one. Only students of the session's class can be marked. */
export function markAttendance(db: Db, sessionId: string, marks: Mark[], actorId: string) {
  return db.transaction(async (tx) => {
    const roster = await getRoster(tx, sessionId);
    if (!roster) throw new AttendanceError("That session no longer exists.");
    const students = new Set(roster.students.map((student) => student.userId));
    if (marks.some((mark) => !students.has(mark.userId))) {
      throw new AttendanceError("One of those people isn't a student of this class.");
    }

    const { cohortId } = roster.session;
    for (const { userId, status } of marks) {
      await setAttendancePoints(tx, {
        userId,
        sessionId,
        cohortId,
        present: status === "present",
      });
      const target = and(eq(s.attendance.sessionId, sessionId), eq(s.attendance.userId, userId));
      if (status === null) {
        await tx.delete(s.attendance).where(target);
        continue;
      }
      await tx
        .insert(s.attendance)
        .values({ sessionId, userId, status, method: "ta", markedBy: actorId })
        .onConflictDoUpdate({
          target: [s.attendance.sessionId, s.attendance.userId],
          // The self check-in time stays as a record of what happened.
          set: { status, method: "ta", markedBy: actorId, updatedAt: new Date() },
        });
    }
    if (marks.length > 0) {
      await audit(tx, {
        actorId,
        action: "attendance.mark",
        entityType: "class_session",
        entityId: sessionId,
        diff: { marks: Object.fromEntries(marks.map((m) => [m.userId, m.status])) },
      });
    }
    return marks.length;
  });
}
