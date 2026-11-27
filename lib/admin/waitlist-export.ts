import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { toCsv } from "./csv";

export function listWaitlist(db: Db) {
  return db
    .select({
      id: s.waitlistEmails.id,
      email: s.waitlistEmails.email,
      cohort: s.cohorts.name,
      source: s.waitlistEmails.source,
      createdAt: s.waitlistEmails.createdAt,
      confirmedAt: s.waitlistEmails.confirmedAt,
      unsubscribedAt: s.waitlistEmails.unsubscribedAt,
    })
    .from(s.waitlistEmails)
    .leftJoin(s.cohorts, eq(s.cohorts.id, s.waitlistEmails.cohortId))
    .orderBy(desc(s.waitlistEmails.createdAt));
}

export async function waitlistCsv(db: Db) {
  const rows = await listWaitlist(db);
  return toCsv([
    ["email", "class", "source", "signed_up_at", "confirmed_at", "unsubscribed_at"],
    ...rows.map((row) => [
      row.email,
      row.cohort ?? "",
      row.source,
      row.createdAt.toISOString(),
      row.confirmedAt?.toISOString() ?? "",
      row.unsubscribedAt?.toISOString() ?? "",
    ]),
  ]);
}
