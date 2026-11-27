/** The allowlist and role assignment. Access needs both (SPEC §3). */
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getViewer } from "../auth/roles";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import type { StaffRole } from "./access";

export type StaffIdentity = { kind: "email" | "github"; value: string };

export const normaliseIdentity = ({ kind, value }: StaffIdentity) => ({
  kind,
  value: value.trim().replace(/^@/, "").toLowerCase(),
});

/** Users who have proved they own this address or GitHub login. */
export async function matchingUserIds(db: Db, identity: StaffIdentity) {
  const { kind, value } = normaliseIdentity(identity);
  const rows =
    kind === "email"
      ? await db
          .select({ id: s.users.id })
          .from(s.users)
          .where(and(eq(s.users.email, value), isNotNull(s.users.emailVerified)))
      : await db
          .select({ id: s.accounts.userId })
          .from(s.accounts)
          .where(
            and(eq(s.accounts.provider, "github"), sql`lower(${s.accounts.username}) = ${value}`),
          );
  return rows.map((row) => row.id);
}

/**
 * Adds (or updates) an allowlist entry and gives matching users the role.
 * Returns how many existing users got it; 0 means they haven't signed in yet.
 */
export async function grantStaff(
  db: Db,
  identity: StaffIdentity,
  role: StaffRole,
  addedBy: string | null,
) {
  const { kind, value } = normaliseIdentity(identity);
  const column = kind === "email" ? s.staffAllowlist.email : s.staffAllowlist.githubLogin;
  await db
    .insert(s.staffAllowlist)
    .values({
      email: kind === "email" ? value : null,
      githubLogin: kind === "github" ? value : null,
      intendedRole: role,
      addedBy,
    })
    .onConflictDoUpdate({ target: column, set: { intendedRole: role } });

  const ids = await matchingUserIds(db, identity);
  if (ids.length > 0) {
    await db.update(s.users).set({ staffRole: role }).where(inArray(s.users.id, ids));
  }
  return ids.length;
}

export async function listStaff(db: Db) {
  const entries = await db.select().from(s.staffAllowlist).orderBy(asc(s.staffAllowlist.createdAt));
  return Promise.all(
    entries.map(async (entry) => {
      const identity: StaffIdentity = entry.email
        ? { kind: "email", value: entry.email }
        : { kind: "github", value: entry.githubLogin! };
      const ids = await matchingUserIds(db, identity);
      const users = ids.length
        ? await db
            .select({
              id: s.users.id,
              name: s.users.name,
              staffRole: s.users.staffRole,
              hasAuthenticator: s.users.staff2faEnabled,
            })
            .from(s.users)
            .where(inArray(s.users.id, ids))
        : [];
      return { id: entry.id, identity, intendedRole: entry.intendedRole, users };
    }),
  );
}

export class StaffChangeError extends Error {}

async function activeMentorIds(db: Db) {
  const rows = await db
    .select({ id: s.users.id })
    .from(s.users)
    .where(eq(s.users.staffRole, "mentor"));
  const viewers = await Promise.all(rows.map((row) => getViewer(db, row.id)));
  return viewers.filter((v) => v?.staffRole === "mentor").map((v) => v!.id);
}

/**
 * Runs an allowlist change in a transaction and rolls it back if it would leave no
 * working mentor, or take away the acting mentor's own access.
 */
function guarded(db: Db, actorId: string, change: (tx: Db) => Promise<void>) {
  return db.transaction(async (tx) => {
    await change(tx);
    const mentors = await activeMentorIds(tx);
    if (mentors.length === 0) throw new StaffChangeError("That would leave no mentor.");
    if (!mentors.includes(actorId)) {
      throw new StaffChangeError("You can't remove your own mentor access.");
    }
  });
}

export function setStaffRole(db: Db, entryId: string, role: StaffRole, actorId: string) {
  return guarded(db, actorId, async (tx) => {
    const entry = await tx.query.staffAllowlist.findFirst({
      where: eq(s.staffAllowlist.id, entryId),
    });
    if (!entry) throw new StaffChangeError("That entry no longer exists.");
    const identity: StaffIdentity = entry.email
      ? { kind: "email", value: entry.email }
      : { kind: "github", value: entry.githubLogin! };
    await grantStaff(tx, identity, role, actorId);
  });
}

export function revokeStaff(db: Db, entryId: string, actorId: string) {
  return guarded(db, actorId, async (tx) => {
    const entry = (await listStaff(tx)).find((e) => e.id === entryId);
    if (!entry) throw new StaffChangeError("That entry no longer exists.");
    await tx.delete(s.staffAllowlist).where(eq(s.staffAllowlist.id, entryId));
    // Anyone no longer matched by another entry loses the role too.
    for (const user of entry.users) {
      const viewer = await getViewer(tx, user.id);
      if (viewer && !viewer.staffRole) {
        await tx.update(s.users).set({ staffRole: null }).where(eq(s.users.id, user.id));
      }
    }
  });
}
