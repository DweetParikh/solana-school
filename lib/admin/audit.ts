import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  diff?: Record<string, unknown> | null;
  ip?: string | null;
};

export async function audit(db: Db, entry: AuditEntry) {
  await db.insert(s.auditLog).values(entry);
}

/** Only the fields that changed, as { field: { from, to } }. */
export function changes(before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after)])) {
    const from = before?.[key] ?? null;
    const to = after[key] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) diff[key] = { from, to };
  }
  return diff;
}
