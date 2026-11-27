/** One person is one `users` row with many `accounts` (SPEC §4.1). */
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import type { Identity } from "./identity";
import { SIGN_IN_PROVIDERS, type AuthErrorCode, type SignInProvider } from "./providers";

type Result = { userId: string } | { error: AuthErrorCode };

const isUniqueViolation = (error: unknown): boolean => {
  const { code, cause } = (error ?? {}) as { code?: string; cause?: unknown };
  return code === "23505" || (cause !== undefined && isUniqueViolation(cause));
};

/**
 * Decides which user a sign-in belongs to, creating or linking as needed.
 * `signedInUserId` is the user of the current session, if any.
 */
export async function resolveSignIn(
  db: Db,
  identity: Identity,
  signedInUserId: string | null,
): Promise<Result> {
  try {
    return await resolveOnce(db, identity, signedInUserId);
  } catch (error) {
    // Two simultaneous sign-ins can race to insert; the second attempt finds the row.
    if (!isUniqueViolation(error)) throw error;
    return resolveOnce(db, identity, signedInUserId);
  }
}

function resolveOnce(db: Db, identity: Identity, signedInUserId: string | null) {
  return db.transaction(async (tx): Promise<Result> => {
    const sessionUser = signedInUserId
      ? await tx.query.users.findFirst({ where: eq(s.users.id, signedInUserId) })
      : undefined;

    const [existing] = await tx
      .select({ id: s.accounts.id, userId: s.accounts.userId })
      .from(s.accounts)
      .where(
        and(
          eq(s.accounts.provider, identity.provider),
          eq(s.accounts.providerAccountId, identity.providerAccountId),
        ),
      );
    if (existing) {
      if (sessionUser && existing.userId !== sessionUser.id) return { error: "AccountInUse" };
      // Usernames can change at the provider; staff allowlisting relies on the current one.
      await tx
        .update(s.accounts)
        .set({ username: identity.username })
        .where(eq(s.accounts.id, existing.id));
      return { userId: existing.userId };
    }

    const emailOwner = identity.verifiedEmail
      ? await tx.query.users.findFirst({ where: eq(s.users.email, identity.verifiedEmail) })
      : undefined;

    let user = sessionUser;
    // Auto-link only when both sides have proved the address.
    if (!user && emailOwner?.emailVerified) user = emailOwner;

    if (user) {
      const [sameProvider] = await tx
        .select({ id: s.accounts.id })
        .from(s.accounts)
        .where(and(eq(s.accounts.userId, user.id), eq(s.accounts.provider, identity.provider)));
      if (sameProvider) return { error: "ProviderAlreadyLinked" };

      // Fill an empty email from a verified one, unless another user already holds it.
      if (!user.email && identity.verifiedEmail && !emailOwner) {
        await tx
          .update(s.users)
          .set({ email: identity.verifiedEmail, emailVerified: new Date() })
          .where(eq(s.users.id, user.id));
      }
    } else {
      const email = emailOwner ? null : identity.verifiedEmail;
      [user] = await tx
        .insert(s.users)
        .values({
          name: identity.name,
          image: identity.image,
          email,
          emailVerified: email ? new Date() : null,
        })
        .returning();
    }

    await tx.insert(s.accounts).values({
      userId: user!.id,
      type: identity.provider === "solana" ? "credentials" : "oauth",
      provider: identity.provider,
      providerAccountId: identity.providerAccountId,
      username: identity.username,
    });
    await tx.insert(s.auditLog).values({
      actorId: user!.id,
      action: "account.link",
      entityType: "account",
      entityId: identity.provider,
    });
    return { userId: user!.id };
  });
}

export function listAccounts(db: Db, userId: string) {
  return db
    .select({
      provider: s.accounts.provider,
      providerAccountId: s.accounts.providerAccountId,
      username: s.accounts.username,
    })
    .from(s.accounts)
    .where(eq(s.accounts.userId, userId))
    .orderBy(asc(s.accounts.createdAt));
}

/** Removes a sign-in method, never the last one. */
export function unlinkAccount(db: Db, userId: string, provider: SignInProvider) {
  return db.transaction(async (tx): Promise<{ ok: true } | { error: AuthErrorCode }> => {
    // Row locks stop two concurrent unlinks from each leaving "the other one".
    const methods = await tx
      .select({ id: s.accounts.id, provider: s.accounts.provider })
      .from(s.accounts)
      .where(
        and(eq(s.accounts.userId, userId), inArray(s.accounts.provider, [...SIGN_IN_PROVIDERS])),
      )
      .for("update");
    const target = methods.filter((account) => account.provider === provider);
    if (target.length === 0) return { ok: true };
    if (target.length === methods.length) return { error: "LastMethod" };

    await tx.delete(s.accounts).where(
      inArray(
        s.accounts.id,
        target.map((account) => account.id),
      ),
    );
    await tx.insert(s.auditLog).values({
      actorId: userId,
      action: "account.unlink",
      entityType: "account",
      entityId: provider,
    });
    return { ok: true };
  });
}
