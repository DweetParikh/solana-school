/** Server side of Sign In With Solana. Single-use nonces, strict checks. */
import { randomBytes } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import bs58 from "bs58";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";
import { parseSiwsMessage, SIWS_STATEMENT } from "./siws-message";

const LIFETIME_MS = 5 * 60_000;
const CLOCK_SKEW_MS = 60_000;

export type SiwsConfig = { domain: string; chainId: string };

export async function createSiwsChallenge(db: Db, config: SiwsConfig, now: Date) {
  const nonce = randomBytes(24).toString("hex");
  const expiresAt = new Date(now.getTime() + LIFETIME_MS);
  await db.delete(s.siwsNonces).where(lt(s.siwsNonces.expiresAt, now));
  await db.insert(s.siwsNonces).values({ nonce, expiresAt });
  return {
    ...config,
    statement: SIWS_STATEMENT,
    nonce,
    issuedAt: now.toISOString(),
    expirationTime: expiresAt.toISOString(),
  };
}

function signatureIsValid(message: string, signature: string, address: string) {
  try {
    const publicKey = bs58.decode(address);
    const bytes = bs58.decode(signature);
    if (publicKey.length !== 32 || bytes.length !== 64) return false;
    return ed25519.verify(bytes, new TextEncoder().encode(message), publicKey, { zip215: false });
  } catch {
    return false;
  }
}

/** Returns the wallet address if everything checks out, and burns the nonce. */
export async function verifySiws(
  db: Db,
  input: { message: string; signature: string },
  config: SiwsConfig,
  now: Date,
) {
  if (input.message.length > 1000 || input.signature.length > 100) return null;
  const fields = parseSiwsMessage(input.message);
  if (!fields) return null;
  if (
    fields.domain !== config.domain ||
    fields.chainId !== config.chainId ||
    fields.statement !== SIWS_STATEMENT
  ) {
    return null;
  }

  const issuedAt = Date.parse(fields.issuedAt);
  const expires = Date.parse(fields.expirationTime);
  const time = now.getTime();
  // Written so that unparseable dates (NaN) fail.
  const fresh =
    issuedAt <= time + CLOCK_SKEW_MS && expires > time && expires - issuedAt <= LIFETIME_MS;
  if (!fresh) return null;

  // Checked before burning, so a forged request can't use up someone's nonce.
  if (!signatureIsValid(input.message, input.signature, fields.address)) return null;

  // One atomic statement: of two simultaneous requests, only one can burn the nonce.
  const burned = await db
    .update(s.siwsNonces)
    .set({ usedAt: now })
    .where(
      and(
        eq(s.siwsNonces.nonce, fields.nonce),
        isNull(s.siwsNonces.usedAt),
        gt(s.siwsNonces.expiresAt, now),
      ),
    )
    .returning({ id: s.siwsNonces.id });

  return burned.length === 1 ? fields.address : null;
}
