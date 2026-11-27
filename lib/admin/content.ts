/**
 * Save, delete and draft, for any resource. Each runs in a transaction with its audit
 * entry. Callers must already have checked the actor's role.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { audit, changes } from "./audit";
import { coerce, type FormValues } from "./fields";
import type { Resource } from "./resource";

export type FieldErrors = Record<string, string>;
export type Outcome =
  { ok: true; id: string } | { ok: false; errors: FieldErrors; message: string };

const failure = (message: string, errors: FieldErrors = {}) =>
  ({ ok: false, message, errors }) as const;

export async function validate(db: Db, resource: Resource, values: FormValues) {
  const fields = await resource.fields(db);
  const result = resource.schema.safeParse(coerce(fields, values));
  if (result.success) return { ok: true as const, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    errors[String(issue.path[0] ?? "")] ??= issue.message;
  }
  return failure("Please fix the highlighted fields.", errors);
}

/** Postgres error codes arrive wrapped by Drizzle. */
function pgCode(error: unknown): string | undefined {
  const { code, cause } = (error ?? {}) as { code?: string; cause?: unknown };
  return code ?? (cause ? pgCode(cause) : undefined);
}

function explain(error: unknown) {
  switch (pgCode(error)) {
    case "23505":
      return "Something already uses one of these values (such as the web address or order number).";
    case "23503":
      return "That refers to something that no longer exists.";
    default:
      return null;
  }
}

const draftKey = (resource: Resource, recordId: string) =>
  and(eq(s.contentDrafts.resource, resource.key), eq(s.contentDrafts.recordId, recordId));

export async function getDraft(db: Db, resource: Resource, recordId: string) {
  if (!resource.drafts) return null;
  const [draft] = await db.select().from(s.contentDrafts).where(draftKey(resource, recordId));
  return draft ?? null;
}

/** Writes to the live tables (this is "Publish" for resources with drafts). */
export async function saveRecord(
  db: Db,
  resource: Resource,
  id: string | null,
  values: FormValues,
  actorId: string,
): Promise<Outcome> {
  if (!id && !resource.canCreate) return failure("New records can't be created here.");
  const checked = await validate(db, resource, values);
  if (!checked.ok) return checked;
  try {
    const savedId = await db.transaction(async (tx) => {
      const before = id ? await resource.load(tx, id) : null;
      if (id && !before) throw new MissingRecord();
      const newId = await resource.save(tx, id, checked.data, actorId);
      const after = await resource.load(tx, newId);
      await audit(tx, {
        actorId,
        action: id ? "content.update" : "content.create",
        entityType: resource.key,
        entityId: newId,
        diff: changes(before, after ?? {}),
      });
      if (id && resource.drafts) await tx.delete(s.contentDrafts).where(draftKey(resource, id));
      return newId;
    });
    return { ok: true, id: savedId };
  } catch (error) {
    if (error instanceof MissingRecord) return failure("That record no longer exists.");
    const message = explain(error);
    if (!message) throw error;
    return failure(message);
  }
}

class MissingRecord extends Error {}

/** Keeps changes aside without touching what's live. */
export async function saveDraft(
  db: Db,
  resource: Resource,
  id: string,
  values: FormValues,
  actorId: string,
): Promise<Outcome> {
  if (!resource.drafts) return failure("This content has no drafts.");
  const checked = await validate(db, resource, values);
  if (!checked.ok) return checked;
  if (!(await resource.load(db, id))) return failure("That record no longer exists.");
  await db.transaction(async (tx) => {
    await tx
      .insert(s.contentDrafts)
      .values({ resource: resource.key, recordId: id, values, authorId: actorId })
      .onConflictDoUpdate({
        target: [s.contentDrafts.resource, s.contentDrafts.recordId],
        set: { values, authorId: actorId, updatedAt: new Date() },
      });
    await audit(tx, { actorId, action: "draft.save", entityType: resource.key, entityId: id });
  });
  return { ok: true, id };
}

export async function discardDraft(db: Db, resource: Resource, id: string, actorId: string) {
  await db.transaction(async (tx) => {
    await tx.delete(s.contentDrafts).where(draftKey(resource, id));
    await audit(tx, { actorId, action: "draft.discard", entityType: resource.key, entityId: id });
  });
}

export async function deleteRecord(db: Db, resource: Resource, id: string, actorId: string) {
  if (!resource.canDelete || !resource.remove) return failure("This can't be deleted.");
  await db.transaction(async (tx) => {
    const before = await resource.load(tx, id);
    if (!before) return;
    await resource.remove!(tx, id);
    await audit(tx, {
      actorId,
      action: "content.delete",
      entityType: resource.key,
      entityId: id,
      diff: changes(before, {}),
    });
  });
  return { ok: true as const, id };
}

/** Record ids come from the URL; reject anything that isn't one before querying. */
export const isRecordId = (resource: Resource, id: string) =>
  resource.singleton ? id === "main" : z.uuid().safeParse(id).success;
