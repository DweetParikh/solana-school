/**
 * Assignments. Like sessions, these aren't in the `resources` registry: TAs manage them
 * too (SPEC §5.4).
 */
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "../../db/schema";
import type { Db } from "../../db/queries/public";
import { parseRepo } from "../../github/repo";
import { isTimeZone, timeZones, toZonedInput, zonedToUtc } from "../../schedule/time";
import {
  cohortOptions,
  defineResource,
  integer,
  nullableText,
  publishedLabel,
  required,
  slug,
  text,
  uuid,
} from "../resource";

const repository = nullableText(200).transform((value, ctx) => {
  if (value === null) return null;
  const repo = parseRepo(value);
  if (repo) return repo;
  ctx.addIssue({ code: "custom", message: 'Write it as "owner/name", or paste its address' });
  return z.NEVER;
});

const schema = z
  .object({
    cohortId: uuid,
    title: required(150),
    slug,
    brief: text(),
    repoFullName: repository,
    templateRepo: repository,
    dueAtLocal: nullableText(16),
    dueTimezone: required(60).refine(isTimeZone, "Choose a timezone"),
    points: integer(0, 1000),
    required: z.boolean(),
    published: z.boolean(),
  })
  .superRefine((assignment, ctx) => {
    if (assignment.published && !assignment.repoFullName) {
      ctx.addIssue({
        code: "custom",
        path: ["repoFullName"],
        message: "Students need a repository before this can be published",
      });
    }
  })
  .transform(({ dueAtLocal, ...assignment }, ctx) => {
    if (!dueAtLocal) return { ...assignment, dueAt: null };
    const dueAt = zonedToUtc(dueAtLocal, assignment.dueTimezone);
    if (!dueAt) {
      ctx.addIssue({
        code: "custom",
        path: ["dueAtLocal"],
        message: "That time doesn't exist in this timezone (check for a clock change)",
      });
      return z.NEVER;
    }
    return { ...assignment, dueAt };
  });

export class AssignmentRuleError extends Error {}

const hasSubmissions = async (db: Db, assignmentId: string) =>
  (await db.$count(s.submissions, eq(s.submissions.assignmentId, assignmentId))) > 0;

export const assignments = defineResource({
  key: "assignments",
  title: "Assignments",
  singular: "assignment",
  description:
    "Students see published assignments of their class. Saving makes changes live straight away.",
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
    { name: "title", label: "Title", type: "text", required: true },
    {
      name: "slug",
      label: "Short name",
      type: "text",
      required: true,
      help: 'Like "week-1-vault". Students use it as their branch name.',
    },
    { name: "brief", label: "Brief", type: "markdown" },
    {
      name: "repoFullName",
      label: "Assignment repository",
      type: "text",
      help: 'Where students open pull requests, as "owner/name". The GitHub App must be installed on it.',
    },
    {
      name: "templateRepo",
      label: "Starter template repository",
      type: "text",
      help: 'Optional. It must be marked "Template repository" in its GitHub settings.',
    },
    { name: "dueAtLocal", label: "Due date and time", type: "localtime" },
    {
      name: "dueTimezone",
      label: "Timezone of that time",
      type: "select",
      options: timeZones().map((zone) => ({ value: zone, label: zone })),
      required: true,
    },
    { name: "points", label: "Points for approval", type: "number", required: true },
    { name: "required", label: "Required for the certificate", type: "checkbox" },
    { name: "published", label: "Published (students can see it)", type: "checkbox" },
  ],
  schema,
  list: async (db) =>
    (await db.select().from(s.assignments).orderBy(asc(s.assignments.title))).map((row) => ({
      id: row.id,
      title: row.title,
      status: publishedLabel(row.published),
    })),
  load: async (db, id) => {
    const [row] = await db.select().from(s.assignments).where(eq(s.assignments.id, id));
    if (!row) return null;
    return {
      cohortId: row.cohortId,
      title: row.title,
      slug: row.slug,
      brief: row.brief,
      repoFullName: row.repoFullName ?? "",
      templateRepo: row.templateRepo ?? "",
      dueAtLocal: row.dueAt ? toZonedInput(row.dueAt, row.dueTimezone) : "",
      dueTimezone: row.dueTimezone,
      points: String(row.points),
      required: row.required,
      published: row.published,
    };
  },
  save: async (db, id, data) => {
    if (!id) {
      const [row] = await db.insert(s.assignments).values(data).returning();
      return row!.id;
    }
    // Submissions belong to students of this class.
    const [sameClass] = await db
      .select({ id: s.assignments.id })
      .from(s.assignments)
      .where(and(eq(s.assignments.id, id), eq(s.assignments.cohortId, data.cohortId)));
    if (!sameClass && (await hasSubmissions(db, id))) {
      throw new AssignmentRuleError("It has submissions, so it can't move to another class.");
    }
    await db.update(s.assignments).set(data).where(eq(s.assignments.id, id));
    return id;
  },
  remove: async (db, id) => {
    // Deleting would erase approvals that certificates depend on.
    if (await hasSubmissions(db, id)) {
      throw new AssignmentRuleError(
        "It has submissions, so it can't be deleted. Unpublish it to hide it.",
      );
    }
    await db.delete(s.assignments).where(eq(s.assignments.id, id));
  },
});
