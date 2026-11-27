/**
 * Live sessions. Not in the `resources` registry: TAs manage these too (SPEC §5.4), so
 * they have their own staff pages with their own role check.
 */
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "../../db/schema";
import type { Db } from "../../db/queries/public";
import { isTimeZone, timeZones, toZonedInput, zonedToUtc } from "../../schedule/time";
import { cohortOptions, defineResource, integer, nullableText, required, uuid } from "../resource";

/** Only Google Meet: students are sent straight to whatever is saved here. */
export function isMeetUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "meet.google.com" && !url.username;
  } catch {
    return false;
  }
}

const schema = z
  .object({
    cohortId: uuid,
    week: integer(1, 52),
    title: required(150),
    startsAtLocal: required(16),
    timezone: required(60).refine(isTimeZone, "Choose a timezone"),
    durationMin: integer(5, 600),
    meetUrl: nullableText(300).refine(
      (value) => value === null || isMeetUrl(value),
      "Paste a link that starts with https://meet.google.com/",
    ),
    isDemoDay: z.boolean(),
    summary: nullableText(2000),
  })
  .transform(({ startsAtLocal, ...session }, ctx) => {
    const startsAt = zonedToUtc(startsAtLocal, session.timezone);
    if (!startsAt) {
      ctx.addIssue({
        code: "custom",
        path: ["startsAtLocal"],
        message: "That time doesn't exist in this timezone (check for a clock change)",
      });
      return z.NEVER;
    }
    return { ...session, startsAt };
  });

export class SessionRuleError extends Error {}

const hasAttendance = async (db: Db, sessionId: string) =>
  (await db.$count(s.attendance, eq(s.attendance.sessionId, sessionId))) > 0;

export const classSessions = defineResource({
  key: "sessions",
  title: "Sessions",
  singular: "session",
  description:
    "Changes show on the schedule straight away. The Meet link is only given to the class's students and staff.",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    {
      name: "cohortId",
      label: "Class",
      type: "select",
      options: await cohortOptions(db),
      required: true,
    },
    { name: "week", label: "Week", type: "number", required: true },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "startsAtLocal", label: "Date and start time", type: "localtime", required: true },
    {
      name: "timezone",
      label: "Timezone of that time",
      type: "select",
      options: timeZones().map((zone) => ({ value: zone, label: zone })),
      required: true,
      help: "Visitors see the time converted to their own timezone.",
    },
    { name: "durationMin", label: "Length in minutes", type: "number", required: true },
    { name: "meetUrl", label: "Google Meet link", type: "url" },
    { name: "isDemoDay", label: "This is Demo Day", type: "checkbox" },
    { name: "summary", label: "Summary", type: "textarea", help: "Goes into calendar feeds." },
  ],
  schema,
  list: async (db) =>
    (await db.select().from(s.classSessions).orderBy(asc(s.classSessions.startsAt))).map((row) => ({
      id: row.id,
      title: row.title,
    })),
  load: async (db, id) => {
    const [row] = await db.select().from(s.classSessions).where(eq(s.classSessions.id, id));
    if (!row) return null;
    return {
      cohortId: row.cohortId,
      week: String(row.week),
      title: row.title,
      startsAtLocal: toZonedInput(row.startsAt, row.timezone),
      timezone: row.timezone,
      durationMin: String(row.durationMin),
      meetUrl: row.meetUrl ?? "",
      isDemoDay: row.isDemoDay,
      summary: row.summary ?? "",
    };
  },
  save: async (db, id, data) => {
    if (!id) {
      const [row] = await db.insert(s.classSessions).values(data).returning();
      return row!.id;
    }
    // Moving a session would leave attendance pointing at another class's students.
    const [moved] = await db
      .select({ id: s.classSessions.id })
      .from(s.classSessions)
      .where(and(eq(s.classSessions.id, id), eq(s.classSessions.cohortId, data.cohortId)));
    if (!moved && (await hasAttendance(db, id))) {
      throw new SessionRuleError("Attendance is recorded, so this can't move to another class.");
    }
    await db.update(s.classSessions).set(data).where(eq(s.classSessions.id, id));
    return id;
  },
  remove: async (db, id) => {
    // Deleting would erase attendance that certificates depend on.
    if (await hasAttendance(db, id)) {
      throw new SessionRuleError("Attendance is recorded, so this session can't be deleted.");
    }
    await db.delete(s.classSessions).where(eq(s.classSessions.id, id));
  },
});
