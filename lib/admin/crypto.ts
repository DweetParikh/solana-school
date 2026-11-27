/** Encryption for stored secrets, and the signed cookie that proves the second sign-in step. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { timingSafeEqual } from "node:crypto";

const aesKey = (key: string) => createHash("sha256").update(`totp:${key}`).digest();

/** AES-256-GCM. Output is "iv.tag.ciphertext" in base64url. */
export function encryptSecret(plain: string, key: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", aesKey(key), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

export function decryptSecret(sealed: string, key: string) {
  const [iv, tag, data] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", aesKey(key), iv!, { authTagLength: 16 });
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(data!), decipher.final()]).toString("utf8");
}

/** SPEC §4.3: staff access is shorter-lived than a student session. */
export const STAFF_SESSION_SECONDS = 12 * 60 * 60;
export const STAFF_COOKIE = "solana-school.staff";

export type StaffProof = { userId: string; factorId: string; expires: number };

const sign = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(`staff-session:${payload}`).digest("base64url");

export function createStaffToken(proof: StaffProof, secret: string) {
  const payload = Buffer.from(JSON.stringify(proof)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function readStaffToken(token: string | undefined, secret: string, now: Date) {
  const [payload, signature, extra] = token?.split(".") ?? [];
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const proof = JSON.parse(Buffer.from(payload, "base64url").toString()) as StaffProof;
  return proof.expires > now.getTime() ? proof : null;
}
