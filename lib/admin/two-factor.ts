/** The staff second step: an authenticator app (SPEC §4.3). */
import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import { generateTotpSecret, matchTotp } from "./totp";

export function getFactor(db: Db, userId: string) {
  return db.query.totpSecrets.findFirst({ where: eq(s.totpSecrets.userId, userId) });
}

/** The secret to show during setup. Stable across reloads until it's confirmed. */
export async function pendingSecret(db: Db, userId: string, key: string) {
  const existing = await getFactor(db, userId);
  if (existing?.confirmedAt) return null;
  if (existing) return decryptSecret(existing.secretEncrypted, key);
  const secret = generateTotpSecret();
  await db
    .insert(s.totpSecrets)
    .values({ userId, secretEncrypted: encryptSecret(secret, key) })
    .onConflictDoNothing();
  // Re-read, in case two requests raced to create it.
  return decryptSecret((await getFactor(db, userId))!.secretEncrypted, key);
}

/**
 * Checks a code and, on the first success, completes enrolment. Each code works once.
 * Returns the factor id, or null.
 */
export async function verifyStaffCode(
  db: Db,
  userId: string,
  code: string,
  key: string,
  now: Date,
) {
  const factor = await getFactor(db, userId);
  if (!factor) return null;
  const step = matchTotp(decryptSecret(factor.secretEncrypted, key), code, now);
  if (step === null) return null;

  // One atomic statement, so the same code can't be accepted twice.
  const used = await db
    .update(s.totpSecrets)
    .set({ lastUsedStep: step, confirmedAt: factor.confirmedAt ?? now })
    .where(
      and(
        eq(s.totpSecrets.id, factor.id),
        or(isNull(s.totpSecrets.lastUsedStep), lt(s.totpSecrets.lastUsedStep, step)),
      ),
    )
    .returning({ id: s.totpSecrets.id });
  if (used.length !== 1) return null;

  await db.update(s.users).set({ staff2faEnabled: true }).where(eq(s.users.id, userId));
  return factor.id;
}

/** For a lost phone. The next staff sign-in enrols a new authenticator. */
export async function resetFactor(db: Db, userId: string) {
  await db.delete(s.totpSecrets).where(eq(s.totpSecrets.userId, userId));
  await db.update(s.users).set({ staff2faEnabled: false }).where(eq(s.users.id, userId));
}
