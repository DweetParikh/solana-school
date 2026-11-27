/**
 * Signed links for waitlist emails. The signature covers the purpose, so a link made for
 * one thing can't be used for another, and nothing extra has to be stored.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type LinkPurpose = "waitlist-confirm" | "waitlist-unsubscribe";

const sign = (secret: string, purpose: LinkPurpose, body: string) =>
  createHmac("sha256", secret).update(`${purpose}\n${body}`).digest("base64url");

/** `expiresAt` null means the link never expires (unsubscribing must always work). */
export function createLinkToken(
  secret: string,
  purpose: LinkPurpose,
  id: string,
  expiresAt: Date | null,
) {
  const expiry = expiresAt ? Math.floor(expiresAt.getTime() / 1000) : 0;
  const body = `${id}.${expiry}`;
  return `${body}.${sign(secret, purpose, body)}`;
}

/** The id inside a valid, unexpired token; otherwise null. */
export function readLinkToken(secret: string, purpose: LinkPurpose, token: unknown, now: Date) {
  if (typeof token !== "string" || token.length > 200) return null;
  const [id, expiry, signature, ...rest] = token.split(".");
  if (!id || !expiry || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(secret, purpose, `${id}.${expiry}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (expiry !== "0" && Number(expiry) * 1000 <= now.getTime()) return null;
  return id;
}
