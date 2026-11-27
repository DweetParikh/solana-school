/** Roles are read from the database on every request, never stored in the session (SPEC §3). */
import { and, eq, inArray, or } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { listAccounts } from "./accounts";

export type Role = "applicant" | "student" | "alumni" | "ta" | "mentor";

export async function getViewer(db: Db, userId: string) {
  const user = await db.query.users.findFirst({ where: eq(s.users.id, userId) });
  if (!user) return null;

  const [accounts, memberships, applications] = await Promise.all([
    listAccounts(db, userId),
    db
      .select({
        cohortId: s.cohortMembers.cohortId,
        role: s.cohortMembers.role,
        status: s.cohortMembers.status,
      })
      .from(s.cohortMembers)
      .where(eq(s.cohortMembers.userId, userId)),
    db
      .select({ cohortId: s.applications.cohortId, status: s.applications.status })
      .from(s.applications)
      .where(eq(s.applications.userId, userId)),
  ]);

  // Staff need BOTH an allowlist entry and users.staff_role (SPEC §3).
  let staffRole: "ta" | "mentor" | null = null;
  if (user.staffRole) {
    const githubLogins = accounts
      .filter((a) => a.provider === "github" && a.username)
      .map((a) => a.username!.toLowerCase());
    const matches = [
      user.email && user.emailVerified
        ? eq(s.staffAllowlist.email, user.email.toLowerCase())
        : undefined,
      githubLogins.length > 0 ? inArray(s.staffAllowlist.githubLogin, githubLogins) : undefined,
    ].filter((condition) => condition !== undefined);
    if (matches.length > 0) {
      const [entry] = await db
        .select({ id: s.staffAllowlist.id })
        .from(s.staffAllowlist)
        .where(and(or(...matches)));
      if (entry) staffRole = user.staffRole;
    }
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    accounts,
    memberships,
    applications,
    staffRole,
  };
}

export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

/**
 * Whether the viewer holds a role, optionally within one cohort.
 * Staff roles also need the second sign-in step. It arrives in phase 6, so until
 * then nothing sets `secondFactor` and every staff check fails closed.
 */
export function hasRole(
  viewer: Viewer,
  role: Role,
  { cohortId, secondFactor = false }: { cohortId?: string; secondFactor?: boolean } = {},
) {
  if (role === "ta" || role === "mentor") {
    // A mentor can do everything a TA can.
    return secondFactor && (viewer.staffRole === "mentor" || viewer.staffRole === role);
  }

  const inScope = <T extends { cohortId: string }>(rows: T[]) =>
    rows.filter((row) => !cohortId || row.cohortId === cohortId);

  if (role === "applicant") {
    return inScope(viewer.applications).some((a) =>
      ["submitted", "under_review", "waitlisted"].includes(a.status),
    );
  }
  return inScope(viewer.memberships).some((m) =>
    role === "alumni" ? m.status === "graduated" : m.role === "student" && m.status === "active",
  );
}
