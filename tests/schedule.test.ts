/** SPEC §6.3, §6.4 and §14 phase 8: Meet links, check-in, TA marks and calendars. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteRecord, saveRecord } from "../lib/admin/content";
import { classSessions, isMeetUrl } from "../lib/admin/resources/sessions";
import { listPublicSessions } from "../lib/db/queries/public";
import * as s from "../lib/db/schema";
import { checkIn, myAttendance, nextSessionFor, resolveJoinLink } from "../lib/schedule/access";
import { getRoster, markAttendance, summarise } from "../lib/schedule/attendance";
import {
  calendarTokenFor,
  privateCalendar,
  readCalendarToken,
  resetCalendarToken,
} from "../lib/schedule/feed";
import { buildCalendar } from "../lib/schedule/ics";
import { pickScheduleCohort } from "../lib/schedule/pick";
import { timeZones, toZonedInput, windowState, zonedToUtc } from "../lib/schedule/time";

const client = new PGlite();
const db = drizzle(client, { schema: s });

const MEET = "https://meet.google.com/secret-abc-xyz";
const OTHER_MEET = "https://meet.google.com/other-class-link";
const secret = "test-auth-secret-that-is-long-enough!!";
const start = new Date("2027-01-11T15:00:00Z");
const at = (minutes: number) => new Date(start.getTime() + minutes * 60_000);

let cohortId: string;
let otherCohortId: string;
let sessionId: string;
const users: Record<string, string> = {};

const cohort = (slug: string) => ({
  slug,
  name: slug,
  season: "winter" as const,
  year: 2027,
  theme: { season: "winter" as const },
  hero: { tag: "t", headline: "h" },
});

async function session(values: Partial<typeof s.classSessions.$inferInsert> = {}) {
  const [row] = await db
    .insert(s.classSessions)
    .values({
      cohortId,
      week: 1,
      title: "First session",
      startsAt: start,
      durationMin: 90,
      meetUrl: MEET,
      ...values,
    })
    .returning();
  return row!.id;
}

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  for (const table of [s.auditLog, s.users, s.cohorts]) await db.delete(table);
  const cohorts = await db
    .insert(s.cohorts)
    .values([cohort("winter"), cohort("other")])
    .returning();
  cohortId = cohorts[0]!.id;
  otherCohortId = cohorts[1]!.id;
  sessionId = await session();

  const people = [
    "student",
    "second",
    "dropped",
    "graduate",
    "ta",
    "applicant",
    "outsider",
    "staff",
  ];
  for (const name of people) {
    const [row] = await db.insert(s.users).values({ name }).returning();
    users[name] = row!.id;
  }
  const member = (
    name: string,
    role: "student" | "ta" = "student",
    status: "active" | "dropped" | "graduated" = "active",
    inCohort = cohortId,
  ) => ({ cohortId: inCohort, userId: users[name]!, role, status });
  await db
    .insert(s.cohortMembers)
    .values([
      member("student"),
      member("second"),
      member("dropped", "student", "dropped"),
      member("graduate", "student", "graduated"),
      member("ta", "ta"),
      member("outsider", "student", "active", otherCohortId),
    ]);
  await db
    .insert(s.applications)
    .values({ cohortId, userId: users.applicant!, status: "submitted" });
});
afterAll(() => client.close());

const join = (name: string, now = at(0), verifiedStaff = false) =>
  resolveJoinLink(db, { userId: users[name]!, sessionId, now, verifiedStaff });

describe("the Meet link", () => {
  it.each(["dropped", "applicant", "outsider", "staff"])("is never given to: %s", async (name) => {
    const result = await join(name);
    expect(result).toEqual({ ok: false, reason: "students_only" });
  });

  it("says the same for a session that doesn't exist", async () => {
    const result = await resolveJoinLink(db, {
      userId: users.student!,
      sessionId: "4b3f2a10-0000-4000-8000-000000000000",
      now: at(0),
    });
    expect(result).toEqual({ ok: false, reason: "students_only" });
  });

  it("doesn't tell outsiders whether the session is open", async () => {
    expect(await join("outsider", at(-500))).toEqual({ ok: false, reason: "students_only" });
  });

  it("is given to the class's students and staff, and to verified staff", async () => {
    for (const name of ["student", "ta", "graduate"]) {
      expect(await join(name), name).toEqual({ ok: true, url: MEET });
    }
    expect(await join("staff", at(0), true)).toEqual({ ok: true, url: MEET });
  });

  it("is only available from 10 minutes before the start until the end", async () => {
    expect(await join("student", at(-10.1))).toEqual({ ok: false, reason: "not_yet" });
    expect(await join("student", at(-10))).toEqual({ ok: true, url: MEET });
    expect(await join("student", at(90))).toEqual({ ok: true, url: MEET });
    expect(await join("student", at(90.1))).toEqual({ ok: false, reason: "ended" });
  });

  it("reports a missing link only to people allowed to have it", async () => {
    await db.update(s.classSessions).set({ meetUrl: null });
    expect(await join("student")).toEqual({ ok: false, reason: "no_link" });
    expect(await join("outsider")).toEqual({ ok: false, reason: "students_only" });
  });

  it("is absent from everything the pages are built from", async () => {
    const results = {
      publicList: await listPublicSessions(db, cohortId),
      dashboard: await nextSessionFor(db, users.student!, at(0)),
      roster: await getRoster(db, sessionId, at(0)),
      marks: [...(await myAttendance(db, users.student!, [sessionId]))],
      publicCalendar: buildCalendar("public", await listPublicSessions(db, cohortId)),
    };
    for (const [name, value] of Object.entries(results)) {
      expect(JSON.stringify(value), name).not.toContain("meet.google.com");
    }
  });

  it("is read only by the files meant to handle it", () => {
    const mayReadIt = [
      "lib/db/schema/classes.ts",
      "lib/schedule/access.ts", // after the permission and time checks
      "lib/schedule/feed.ts", // the private calendar
      "lib/admin/resources/sessions.ts", // the staff editor
      "app/staff/(admin)/sessions/page.tsx", // only "is there one?"
    ];
    const found = ["app", "components", "lib"].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .map((file) => path.join(root, file).split(path.sep).join("/"))
        .filter(
          (file) =>
            /\.tsx?$/.test(file) &&
            /\bmeetUrl\b|classSessions\.meetUrl/.test(readFileSync(file, "utf8")),
        ),
    );
    // An exact match, so a scan that silently found nothing would fail too.
    expect(found.sort()).toEqual(mayReadIt.sort());
  });
});

describe("check-in", () => {
  const press = (name: string, now = at(0)) =>
    checkIn(db, { userId: users[name]!, sessionId, now });

  it("is for current students, during the live window, once", async () => {
    for (const name of ["ta", "graduate", "dropped", "outsider", "applicant", "staff"]) {
      expect(await press(name), name).toBe("students_only");
    }
    expect(await press("student", at(-11))).toBe("not_yet");
    expect(await press("student", at(91))).toBe("ended");
    expect(await press("student", at(-5))).toBe("checked_in");
    expect(await press("student")).toBe("already");
    expect(await db.$count(s.attendance)).toBe(1);
    const [row] = await db.select().from(s.attendance);
    expect(row).toMatchObject({ status: "present", method: "self", checkedInAt: at(-5) });
  });

  it("never overrides a TA's mark", async () => {
    await markAttendance(db, sessionId, [{ userId: users.student!, status: "absent" }], users.ta!);
    expect(await press("student")).toBe("already");
    expect((await db.select().from(s.attendance))[0]!.status).toBe("absent");
  });
});

describe("TA marks", () => {
  const mark = (name: string, status: "present" | "absent" | "excused" | null) =>
    markAttendance(db, sessionId, [{ userId: users[name]!, status }], users.ta!);

  it("lists the class's students, past and present, and no one else", async () => {
    const roster = (await getRoster(db, sessionId, at(0)))!;
    expect(roster.students.map((student) => student.name).sort()).toEqual([
      "graduate",
      "second",
      "student",
    ]);
  });

  it("overrides a check-in, keeps its time, clears marks and records who did it", async () => {
    await checkIn(db, { userId: users.student!, sessionId, now: at(0) });
    await mark("student", "excused");
    const [row] = await db.select().from(s.attendance);
    expect(row).toMatchObject({
      status: "excused",
      method: "ta",
      markedBy: users.ta,
      checkedInAt: at(0),
    });
    await mark("student", null);
    expect(await db.$count(s.attendance)).toBe(0);
    expect(await db.$count(s.auditLog, eq(s.auditLog.action, "attendance.mark"))).toBe(2);
  });

  it("refuses anyone who isn't a student of that class, and saves nothing", async () => {
    await expect(
      markAttendance(
        db,
        sessionId,
        [
          { userId: users.student!, status: "present" },
          { userId: users.outsider!, status: "present" },
        ],
        users.ta!,
      ),
    ).rejects.toThrow(/isn't a student/);
    expect(await db.$count(s.attendance)).toBe(0);
  });
});

describe("attendance percentage", () => {
  const list = [0, 1, 2, 3, 4].map((day) => ({
    id: `s${day}`,
    startsAt: at(day * 1440),
    durationMin: 90,
    isDemoDay: day === 2,
  }));
  const afterThree = at(2 * 1440 + 91);

  it("counts finished sessions, leaves out excused ones and rounds down", () => {
    const marks = new Map([
      ["s0", "present" as const],
      ["s2", "present" as const],
      // A future mark doesn't count yet.
      ["s4", "present" as const],
    ]);
    expect(summarise(list, marks, afterThree)).toEqual({
      attended: 2,
      counted: 3,
      percent: 66,
      attendedDemoDay: true,
    });
    marks.set("s1", "excused" as never);
    expect(summarise(list, marks, afterThree).percent).toBe(100);
  });

  it("is empty before anything has finished, and Demo Day needs presence", () => {
    expect(summarise(list, new Map(), at(0)).percent).toBeNull();
    expect(summarise(list, new Map([["s2", "excused"]]), afterThree).attendedDemoDay).toBe(false);
  });
});

describe("calendar feeds", () => {
  const unfold = (ics: string) => ics.replaceAll("\r\n ", "");

  it("gives a student their own classes' links, and nothing from other classes", async () => {
    await session({ cohortId: otherCohortId, meetUrl: OTHER_MEET });
    const feed = unfold(await privateCalendar(db, users.student!));
    expect(feed).toContain(`LOCATION:${MEET}`);
    expect(feed).not.toContain(OTHER_MEET);
  });

  it("is empty once someone is dropped, and for people with no place", async () => {
    for (const name of ["dropped", "applicant", "staff"]) {
      expect(await privateCalendar(db, users[name]!), name).not.toContain("BEGIN:VEVENT");
    }
  });

  it("opens only with a genuine link, which can be reset", async () => {
    const token = (await calendarTokenFor(db, secret, users.student!))!;
    expect(await readCalendarToken(db, secret, token)).toBe(users.student);
    const forSomeoneElse = token.replace(users.student!, users.outsider!);
    expect(await readCalendarToken(db, secret, forSomeoneElse)).toBeNull();
    expect(await readCalendarToken(db, `${secret}x`, token)).toBeNull();
    expect(await readCalendarToken(db, secret, "a.b.c")).toBeNull();
    expect(await readCalendarToken(db, secret, "")).toBeNull();

    await resetCalendarToken(db, users.student!);
    expect(await readCalendarToken(db, secret, token)).toBeNull();
    const fresh = (await calendarTokenFor(db, secret, users.student!))!;
    expect(await readCalendarToken(db, secret, fresh)).toBe(users.student);
  });

  it("writes valid, safe iCalendar", () => {
    const ics = buildCalendar(
      "Test",
      [
        {
          id: "1",
          title: "Vaults, escrow; and \\ more\r\nEND:VEVENT",
          startsAt: start,
          durationMin: 90,
          description: "é".repeat(120),
        },
      ],
      start,
    );
    expect(ics).toContain("DTSTART:20270111T150000Z\r\nDTEND:20270111T163000Z");
    expect(unfold(ics)).toContain("SUMMARY:Vaults\\, escrow\\; and \\\\ more\\nEND:VEVENT");
    expect(ics.match(/^END:VEVENT/gm)).toHaveLength(1);
    for (const line of ics.split("\r\n")) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    }
    expect(unfold(ics)).toContain("é".repeat(120));
  });
});

describe("times", () => {
  it("converts a clock time in any zone, including half-hour ones", () => {
    expect(zonedToUtc("2027-01-11T20:30", "Asia/Kolkata")).toEqual(start);
    expect(zonedToUtc("2027-01-11T10:00", "America/New_York")).toEqual(start);
    expect(zonedToUtc("2027-07-11T11:00", "America/New_York")).toEqual(
      new Date("2027-07-11T15:00:00Z"),
    );
    expect(toZonedInput(start, "Asia/Kolkata")).toBe("2027-01-11T20:30");
  });

  it("handles clock changes: a skipped hour is refused, a repeated one is the first", () => {
    expect(zonedToUtc("2027-03-14T02:30", "America/New_York")).toBeNull();
    expect(zonedToUtc("2026-11-01T01:30", "America/New_York")).toEqual(
      new Date("2026-11-01T05:30:00Z"),
    );
    expect(zonedToUtc("2027-01-11T10:00", "Mars/Olympus")).toBeNull();
    expect(zonedToUtc("nonsense", "UTC")).toBeNull();
  });

  it("offers current zone names", () => {
    expect(timeZones()).toEqual(expect.arrayContaining(["UTC", "Asia/Kolkata"]));
  });

  it("opens and closes the window, and picks the class with something coming", () => {
    const timing = { startsAt: start, durationMin: 90 };
    expect(windowState(timing, at(-11))).toBe("not_yet");
    expect(windowState(timing, at(45))).toBe("open");
    expect(windowState(timing, at(91))).toBe("ended");
    const done = { name: "done", sessions: [timing] };
    const empty = { name: "empty", sessions: [] };
    const soon = { name: "soon", sessions: [{ startsAt: at(10_000), durationMin: 90 }] };
    expect(pickScheduleCohort([done, soon], at(500))!.name).toBe("soon");
    expect(pickScheduleCohort([empty, done], at(500))!.name).toBe("done");
    expect(pickScheduleCohort([empty], at(500))!.name).toBe("empty");
  });

  it("shows the live session on the dashboard until it ends", async () => {
    const later = await session({ title: "Second", startsAt: at(2880) });
    const next = (now: Date) => nextSessionFor(db, users.student!, now);
    expect((await next(at(30)))!.id).toBe(sessionId);
    expect((await next(at(91)))!.id).toBe(later);
    expect(await next(at(5000))).toBeNull();
    expect(await nextSessionFor(db, users.dropped!, at(0))).toBeNull();
  });
});

describe("editing sessions", () => {
  const form = () => ({
    cohortId,
    week: "2",
    title: "Vaults",
    startsAtLocal: "2027-01-18T20:30",
    timezone: "Asia/Kolkata",
    durationMin: "90",
    meetUrl: MEET,
    isDemoDay: false,
    summary: "",
  });
  const create = async (changes = {}) =>
    saveRecord(db, classSessions, null, { ...form(), ...changes }, users.ta!);

  it("stores UTC, shows the time as typed, and survives an unchanged save", async () => {
    const created = await create();
    if (!created.ok) throw new Error(created.message);
    const row = async () =>
      (await db.select().from(s.classSessions).where(eq(s.classSessions.id, created.id)))[0]!;
    expect((await row()).startsAt).toEqual(new Date("2027-01-18T15:00:00Z"));

    const loaded = (await classSessions.load(db, created.id))!;
    expect(loaded).toEqual(form());
    await saveRecord(db, classSessions, created.id, loaded, users.ta!);
    expect((await row()).startsAt).toEqual(new Date("2027-01-18T15:00:00Z"));
  });

  it("accepts only Google Meet links", async () => {
    expect(isMeetUrl(MEET)).toBe(true);
    for (const url of [
      "http://meet.google.com/abc",
      "https://meet.google.com.evil.example/abc",
      "https://evil.example/meet.google.com",
      "https://user@meet.google.com/abc",
      "javascript:alert(1)",
    ]) {
      expect(isMeetUrl(url), url).toBe(false);
    }
    const refused = await create({ meetUrl: "https://evil.example" });
    expect(!refused.ok && refused.errors.meetUrl).toBeTruthy();
  });

  it("explains a time that doesn't exist", async () => {
    const result = await create({
      startsAtLocal: "2027-03-14T02:30",
      timezone: "America/New_York",
    });
    expect(!result.ok && result.errors.startsAtLocal).toMatch(/doesn't exist/);
  });

  it("protects recorded attendance from being deleted or moved", async () => {
    await checkIn(db, { userId: users.student!, sessionId, now: at(0) });
    await expect(deleteRecord(db, classSessions, sessionId, users.ta!)).rejects.toThrow(
      /can't be deleted/,
    );
    const loaded = (await classSessions.load(db, sessionId))!;
    await expect(
      saveRecord(db, classSessions, sessionId, { ...loaded, cohortId: otherCohortId }, users.ta!),
    ).rejects.toThrow(/can't move/);
    const renamed = await saveRecord(
      db,
      classSessions,
      sessionId,
      { ...loaded, title: "Renamed" },
      users.ta!,
    );
    expect(renamed.ok).toBe(true);
    expect(await db.$count(s.attendance)).toBe(1);
  });

  it("deletes a session nobody has attended", async () => {
    await deleteRecord(db, classSessions, sessionId, users.ta!);
    expect(await db.$count(s.classSessions)).toBe(0);
  });
});
