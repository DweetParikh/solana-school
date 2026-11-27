/** Office hours: one Cal.com booking link per staff member (SPEC §6.11). */
import { asc, eq, isNotNull } from "drizzle-orm";
import { audit } from "./admin/audit";
import { getViewer } from "./auth/roles";
import type { Db } from "./db/queries/public";
import * as s from "./db/schema";

const SEGMENT = "[a-z0-9][a-z0-9._-]{0,63}";
const PATH = new RegExp(`^${SEGMENT}(?:/${SEGMENT}){0,2}$`, "i");

/** "name/30min", from that or from a cal.com address. Null for anything else. */
export function parseCalLink(value: string) {
  const path = value
    .trim()
    .replace(/^https:\/\/(?:www\.)?cal\.com\//i, "")
    .replace(/\/$/, "");
  return PATH.test(path) ? path : null;
}

export class OfficeHoursError extends Error {}

/** Everyone who is staff right now, with their link if they've set one. */
export async function listStaffLinks(db: Db) {
  const candidates = await db
    .select({
      userId: s.users.id,
      calLink: s.staffProfiles.calLink,
      order: s.staffProfiles.displayOrder,
    })
    .from(s.users)
    .leftJoin(s.staffProfiles, eq(s.staffProfiles.userId, s.users.id))
    .where(isNotNull(s.users.staffRole))
    .orderBy(asc(s.staffProfiles.displayOrder), asc(s.users.name), asc(s.users.id));
  const staff = [];
  for (const candidate of candidates) {
    // `getViewer` also requires the allowlist entry, so removed staff disappear at once.
    const viewer = await getViewer(db, candidate.userId);
    if (viewer?.staffRole) {
      staff.push({
        userId: viewer.id,
        name: viewer.name || "Staff",
        role: viewer.staffRole,
        calLink: candidate.calLink,
      });
    }
  }
  return staff;
}

/** Callers decide who may edit whose: a TA only their own (SPEC §5.4). */
export async function saveCalLink(db: Db, userId: string, value: string, actorId: string) {
  const calLink = value.trim() ? parseCalLink(value) : null;
  if (value.trim() && !calLink) {
    throw new OfficeHoursError('Paste a cal.com link, like "https://cal.com/name/30min".');
  }
  if (!(await getViewer(db, userId))?.staffRole) {
    throw new OfficeHoursError("That person isn't staff.");
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(s.staffProfiles)
      .values({ userId, calLink })
      .onConflictDoUpdate({ target: s.staffProfiles.userId, set: { calLink } });
    await audit(tx, {
      actorId,
      action: "office_hours.save",
      entityType: "user",
      entityId: userId,
      diff: { calLink },
    });
  });
}
