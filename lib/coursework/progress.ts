/**
 * Certificate eligibility (SPEC §6.6): every required assignment approved, attendance at
 * the class's threshold, Demo Day attended and a wallet linked. The student's checklist
 * and the staff table both come from `evaluate`, so they can't disagree.
 */
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { summarise, type AttendanceStatus } from "../schedule/attendance";
import { liveWindow, type SessionTiming } from "../schedule/time";
import { studentPlaces, type StudentPlace } from "./places";

type ProgressSession = SessionTiming & { id: string; isDemoDay: boolean };

export type ChecklistItem = {
  key: "assignments" | "attendance" | "demo_day" | "wallet";
  label: string;
  done: boolean;
  detail: string;
};

export function evaluate({
  required,
  approved,
  sessions,
  marks,
  threshold,
  cohortCompleted,
  walletLinked,
  now,
}: {
  /** Ids of the published, required assignments. */
  required: string[];
  /** Ids of the assignments this student has had approved. */
  approved: Set<string>;
  sessions: ProgressSession[];
  marks: Map<string, AttendanceStatus>;
  threshold: number;
  cohortCompleted: boolean;
  walletLinked: boolean;
  now: Date;
}) {
  const done = required.filter((id) => approved.has(id)).length;
  const attendance = summarise(sessions, marks, now);
  const stillToCome = sessions.some((session) => liveWindow(session).closes >= now);
  const hasDemoDay = sessions.some((session) => session.isDemoDay);

  const items: ChecklistItem[] = [
    {
      key: "assignments",
      label: "Required assignments approved",
      // With nothing set yet, nothing has been achieved, until the class is over.
      done: required.length > 0 ? done === required.length : cohortCompleted,
      detail: required.length > 0 ? `${done} of ${required.length}` : "None published yet",
    },
    {
      key: "attendance",
      label: `Attendance of ${threshold}% or more`,
      done: attendance.percent !== null && attendance.percent >= threshold,
      detail:
        attendance.percent === null
          ? "No finished sessions yet"
          : `${attendance.percent}%${stillToCome ? " so far" : ""} (${attendance.attended} of ${attendance.counted})`,
    },
    {
      key: "demo_day",
      label: "Demo Day attended",
      done: attendance.attendedDemoDay,
      detail: attendance.attendedDemoDay
        ? "Attended"
        : hasDemoDay
          ? "Not attended yet"
          : "Not scheduled yet",
    },
    {
      key: "wallet",
      label: "Solana wallet linked",
      done: walletLinked,
      detail: walletLinked ? "Linked" : "Link one in Accounts",
    },
  ];

  return {
    items,
    attendance,
    stillToCome,
    assignments: { approved: done, required: required.length },
    eligible: items.every((item) => item.done),
  };
}

export type Progress = ReturnType<typeof evaluate>;

/** Everything about one class, loaded once, however many students are being checked. */
async function classData(db: Db, cohortId: string) {
  const [sessions, required] = await Promise.all([
    db
      .select({
        id: s.classSessions.id,
        startsAt: s.classSessions.startsAt,
        durationMin: s.classSessions.durationMin,
        isDemoDay: s.classSessions.isDemoDay,
      })
      .from(s.classSessions)
      .where(eq(s.classSessions.cohortId, cohortId)),
    db
      .select({ id: s.assignments.id })
      .from(s.assignments)
      .where(
        and(
          eq(s.assignments.cohortId, cohortId),
          eq(s.assignments.published, true),
          eq(s.assignments.required, true),
        ),
      ),
  ]);
  return { sessions, required: required.map((row) => row.id) };
}

async function studentRecords(
  db: Db,
  userIds: string[],
  { sessions, required }: Awaited<ReturnType<typeof classData>>,
) {
  const [marks, approvals, wallets] = await Promise.all([
    sessions.length && userIds.length
      ? db
          .select({
            userId: s.attendance.userId,
            sessionId: s.attendance.sessionId,
            status: s.attendance.status,
          })
          .from(s.attendance)
          .where(
            and(
              inArray(s.attendance.userId, userIds),
              inArray(
                s.attendance.sessionId,
                sessions.map((session) => session.id),
              ),
            ),
          )
      : [],
    required.length && userIds.length
      ? db
          .select({ userId: s.submissions.userId, assignmentId: s.submissions.assignmentId })
          .from(s.submissions)
          .where(
            and(
              inArray(s.submissions.userId, userIds),
              inArray(s.submissions.assignmentId, required),
              eq(s.submissions.status, "approved"),
            ),
          )
      : [],
    userIds.length
      ? db
          .select({ userId: s.accounts.userId })
          .from(s.accounts)
          .where(and(inArray(s.accounts.userId, userIds), eq(s.accounts.provider, "solana")))
      : [],
  ]);

  return (userId: string) => ({
    marks: new Map(
      marks.filter((m) => m.userId === userId).map((m) => [m.sessionId, m.status] as const),
    ),
    approved: new Set(approvals.filter((a) => a.userId === userId).map((a) => a.assignmentId)),
    walletLinked: wallets.some((wallet) => wallet.userId === userId),
  });
}

async function progressFor(db: Db, userId: string, place: StudentPlace, now: Date) {
  const data = await classData(db, place.cohortId);
  const record = await studentRecords(db, [userId], data);
  return evaluate({
    ...data,
    ...record(userId),
    threshold: place.threshold,
    cohortCompleted: place.cohortStatus === "completed",
    now,
  });
}

/** The signed-in student's checklist, one per class. */
export async function myProgress(db: Db, userId: string, now = new Date()) {
  const places = await studentPlaces(db, userId);
  const results = [];
  for (const place of places) {
    results.push({ place, progress: await progressFor(db, userId, place, now) });
  }
  return results;
}

/** Every student of one class, for the staff table. Callers check the staff role. */
export async function classProgress(db: Db, cohortId: string, now = new Date()) {
  const [cohort] = await db.select().from(s.cohorts).where(eq(s.cohorts.id, cohortId));
  if (!cohort) return null;
  const students = await db
    .select({
      userId: s.users.id,
      name: s.users.name,
      status: s.cohortMembers.status,
      graduatedAt: s.cohortMembers.graduatedAt,
    })
    .from(s.cohortMembers)
    .innerJoin(s.users, eq(s.users.id, s.cohortMembers.userId))
    .where(
      and(
        eq(s.cohortMembers.cohortId, cohortId),
        eq(s.cohortMembers.role, "student"),
        ne(s.cohortMembers.status, "dropped"),
      ),
    )
    .orderBy(s.users.name, s.users.id);

  const data = await classData(db, cohortId);
  const record = await studentRecords(
    db,
    students.map((student) => student.userId),
    data,
  );
  return {
    cohort,
    students: students.map((student) => ({
      ...student,
      progress: evaluate({
        ...data,
        ...record(student.userId),
        threshold: cohort.attendanceThreshold,
        cohortCompleted: cohort.status === "completed",
        now,
      }),
    })),
  };
}
