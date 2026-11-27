/**
 * Session materials (SPEC §5.3) and the student archive. Only people with a place in the
 * class, and staff, see them. The Meet link is never part of these results.
 */
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { audit } from "../admin/audit";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { getMembership, myAttendance } from "../schedule/access";
import { safeUrl } from "../urls";

export const materialKinds = s.materialKind.enumValues;

export class MaterialError extends Error {}

export const materialInput = z.object({
  kind: z.enum(materialKinds, "Choose a type"),
  title: z.string().trim().min(1, "Give it a title").max(150, "Keep the title shorter"),
  url: z
    .string()
    .trim()
    .max(500)
    .transform((value) => value || null)
    .refine((value) => value === null || safeUrl(value) !== null, "Enter a full http(s) link"),
  published: z.boolean(),
});

/** A material is either a link or an uploaded file, never both. */
export async function addMaterial(
  db: Db,
  sessionId: string,
  input: unknown,
  storagePath: string | null,
  actorId: string,
) {
  const parsed = materialInput.safeParse(input);
  if (!parsed.success) throw new MaterialError(parsed.error.issues[0]!.message);
  const material = parsed.data;
  if (Boolean(material.url) === Boolean(storagePath)) {
    throw new MaterialError("Add either a link or a file.");
  }
  if (material.kind === "link" && !material.url)
    throw new MaterialError("A link needs an address.");
  if (material.kind === "file" && !storagePath) throw new MaterialError("Choose a file to upload.");

  await db.transaction(async (tx) => {
    const [session] = await tx
      .select({ id: s.classSessions.id })
      .from(s.classSessions)
      .where(eq(s.classSessions.id, sessionId));
    if (!session) throw new MaterialError("That session no longer exists.");
    const [row] = await tx
      .insert(s.sessionMaterials)
      .values({ sessionId, ...material, storagePath })
      .returning({ id: s.sessionMaterials.id });
    await audit(tx, {
      actorId,
      action: "material.add",
      entityType: "session_material",
      entityId: row!.id,
      diff: { title: material.title, published: material.published },
    });
  });
}

export async function setMaterialPublished(
  db: Db,
  id: string,
  published: boolean,
  actorId: string,
) {
  const [row] = await db
    .update(s.sessionMaterials)
    .set({ published })
    .where(eq(s.sessionMaterials.id, id))
    .returning({ id: s.sessionMaterials.id });
  if (!row) throw new MaterialError("That material no longer exists.");
  await audit(db, {
    actorId,
    action: published ? "material.publish" : "material.unpublish",
    entityType: "session_material",
    entityId: id,
  });
}

/** Returns the stored file to remove, if there was one. */
export async function deleteMaterial(db: Db, id: string, actorId: string) {
  const [row] = await db
    .delete(s.sessionMaterials)
    .where(eq(s.sessionMaterials.id, id))
    .returning();
  if (!row) throw new MaterialError("That material no longer exists.");
  await audit(db, {
    actorId,
    action: "material.delete",
    entityType: "session_material",
    entityId: id,
    diff: { title: row.title },
  });
  return row.storagePath;
}

const materialColumns = {
  id: s.sessionMaterials.id,
  kind: s.sessionMaterials.kind,
  title: s.sessionMaterials.title,
  url: s.sessionMaterials.url,
  isFile: sql<boolean>`${s.sessionMaterials.storagePath} is not null`,
  published: s.sessionMaterials.published,
};

/** Staff see drafts too. */
export function listMaterials(db: Db, sessionId: string, { publishedOnly = false } = {}) {
  return db
    .select(materialColumns)
    .from(s.sessionMaterials)
    .where(
      and(
        eq(s.sessionMaterials.sessionId, sessionId),
        publishedOnly ? eq(s.sessionMaterials.published, true) : undefined,
      ),
    )
    .orderBy(asc(s.sessionMaterials.createdAt), asc(s.sessionMaterials.title));
}

const sessionColumns = {
  id: s.classSessions.id,
  cohortId: s.classSessions.cohortId,
  cohort: s.cohorts.name,
  week: s.classSessions.week,
  title: s.classSessions.title,
  summary: s.classSessions.summary,
  startsAt: s.classSessions.startsAt,
  durationMin: s.classSessions.durationMin,
  isDemoDay: s.classSessions.isDemoDay,
};

/** Every session of the classes this person has a place in, newest first. */
export async function listArchive(db: Db, userId: string) {
  const sessions = await db
    .select(sessionColumns)
    .from(s.cohortMembers)
    .innerJoin(s.classSessions, eq(s.classSessions.cohortId, s.cohortMembers.cohortId))
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
    .where(and(eq(s.cohortMembers.userId, userId), ne(s.cohortMembers.status, "dropped")))
    .orderBy(desc(s.classSessions.startsAt));
  if (sessions.length === 0) return [];
  const ids = sessions.map((session) => session.id);
  const [marks, materials] = await Promise.all([
    myAttendance(db, userId, ids),
    db
      .select({ sessionId: s.sessionMaterials.sessionId })
      .from(s.sessionMaterials)
      .where(
        and(inArray(s.sessionMaterials.sessionId, ids), eq(s.sessionMaterials.published, true)),
      ),
  ]);
  return sessions.map((session) => ({
    ...session,
    attendance: marks.get(session.id),
    materialCount: materials.filter((m) => m.sessionId === session.id).length,
  }));
}

/** Null both for "doesn't exist" and "isn't yours to see". */
export async function getArchiveSession(db: Db, userId: string, sessionId: string) {
  const [session] = await db
    .select(sessionColumns)
    .from(s.classSessions)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.classSessions.cohortId))
    .where(eq(s.classSessions.id, sessionId));
  if (!session) return null;
  const membership = await getMembership(db, userId, session.cohortId);
  if (!membership) return null;
  const [materials, marks] = await Promise.all([
    listMaterials(db, sessionId, { publishedOnly: true }),
    myAttendance(db, userId, [sessionId]),
  ]);
  return { ...session, role: membership.role, materials, attendance: marks.get(sessionId) };
}

/** Where a file is stored, only for someone allowed to download it right now. */
export async function resolveDownload(
  db: Db,
  {
    userId,
    materialId,
    verifiedStaff = false,
  }: { userId: string; materialId: string; verifiedStaff?: boolean },
) {
  const [row] = await db
    .select({
      title: s.sessionMaterials.title,
      published: s.sessionMaterials.published,
      cohortId: s.classSessions.cohortId,
      storagePath: s.sessionMaterials.storagePath,
    })
    .from(s.sessionMaterials)
    .innerJoin(s.classSessions, eq(s.classSessions.id, s.sessionMaterials.sessionId))
    .where(eq(s.sessionMaterials.id, materialId));
  if (!row?.storagePath) return null;
  if (!verifiedStaff) {
    if (!row.published || !(await getMembership(db, userId, row.cohortId))) return null;
  }
  return { storagePath: row.storagePath, title: row.title };
}
