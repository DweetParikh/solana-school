/** SPEC §4 and the phase 5 acceptance checks, on in-memory Postgres. */
import { PGlite } from "@electric-sql/pglite";
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listAccounts, resolveSignIn, unlinkAccount } from "../lib/auth/accounts";
import { identityFromOAuth, identityFromWallet } from "../lib/auth/identity";
import { getViewer, hasRole } from "../lib/auth/roles";
import { safeCallbackPath } from "../lib/auth/safe-redirect";
import { createSiwsChallenge, verifySiws } from "../lib/auth/siws";
import { formatSiwsMessage, type SiwsFields } from "../lib/auth/siws-message";
import * as s from "../lib/db/schema";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const config = { domain: "localhost:3000", chainId: "devnet" };
const now = new Date("2026-11-27T12:00:00Z");

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  await db.delete(s.users);
  await db.delete(s.siwsNonces);
  await db.delete(s.staffAllowlist);
});
afterAll(() => client.close());

const google = (id: string, email: string, verified = true) =>
  identityFromOAuth("google", id, { email, email_verified: verified, name: "G" });
const github = (id: string, login: string) =>
  identityFromOAuth("github", id, { login, email: "claimed@example.com" });
const x = (id: string) => identityFromOAuth("twitter", id, { data: { username: "xuser" } });

async function userId(result: Awaited<ReturnType<typeof resolveSignIn>>) {
  if ("error" in result) throw new Error(result.error);
  return result.userId;
}

function wallet() {
  const secretKey = ed25519.utils.randomSecretKey();
  const address = bs58.encode(ed25519.getPublicKey(secretKey));
  const sign = (message: string) =>
    bs58.encode(ed25519.sign(new TextEncoder().encode(message), secretKey));
  return { address, sign };
}

async function signedChallenge(
  key = wallet(),
  overrides: Partial<SiwsFields> = {},
  at: Date = now,
) {
  const challenge = await createSiwsChallenge(db, config, at);
  const message = formatSiwsMessage({ ...challenge, address: key.address, ...overrides });
  return { message, signature: key.sign(message), address: key.address };
}

describe("account linking", () => {
  it("lets one user link all four sign-in methods", async () => {
    const id = await userId(await resolveSignIn(db, github("1", "octo"), null));
    for (const identity of [x("2"), google("3", "a@example.com"), identityFromWallet("Wallet1")]) {
      expect(await userId(await resolveSignIn(db, identity, id))).toBe(id);
    }
    expect((await listAccounts(db, id)).map((a) => a.provider).sort()).toEqual([
      "github",
      "google",
      "solana",
      "twitter",
    ]);
    expect(await db.$count(s.users)).toBe(1);
    // Later sign-ins with any of them return the same person.
    expect(await userId(await resolveSignIn(db, x("2"), null))).toBe(id);
  });

  it("trusts only Google's verified email", async () => {
    expect(github("1", "octo").verifiedEmail).toBeNull();
    expect(google("1", "A@Example.com").verifiedEmail).toBe("a@example.com");
    expect(google("1", "a@example.com", false).verifiedEmail).toBeNull();
  });

  it("auto-links a verified email only onto a user who also proved it", async () => {
    const [proved] = await db
      .insert(s.users)
      .values({ email: "a@example.com", emailVerified: now })
      .returning();
    expect(await userId(await resolveSignIn(db, google("g", "a@example.com"), null))).toBe(
      proved!.id,
    );

    // Pre-registration attack: an unproved address must not capture the real owner.
    const [unproved] = await db.insert(s.users).values({ email: "b@example.com" }).returning();
    const other = await userId(await resolveSignIn(db, google("h", "b@example.com"), null));
    expect(other).not.toBe(unproved!.id);
  });

  it("refuses an account that belongs to someone else", async () => {
    await resolveSignIn(db, github("1", "first"), null);
    const second = await userId(await resolveSignIn(db, x("2"), null));
    expect(await resolveSignIn(db, github("1", "first"), second)).toEqual({
      error: "AccountInUse",
    });
  });

  it("allows one account per provider", async () => {
    const id = await userId(await resolveSignIn(db, github("1", "one"), null));
    expect(await resolveSignIn(db, github("2", "two"), id)).toEqual({
      error: "ProviderAlreadyLinked",
    });
  });

  it("blocks unlinking the last sign-in method", async () => {
    const id = await userId(await resolveSignIn(db, github("1", "octo"), null));
    // Discord is connect-only, so it doesn't count as a way in.
    await db.insert(s.accounts).values({ userId: id, provider: "discord", providerAccountId: "d" });
    expect(await unlinkAccount(db, id, "github")).toEqual({ error: "LastMethod" });

    await resolveSignIn(db, x("2"), id);
    expect(await unlinkAccount(db, id, "github")).toEqual({ ok: true });
    expect(await unlinkAccount(db, id, "twitter")).toEqual({ error: "LastMethod" });
  });
});

describe("Sign In With Solana", () => {
  it("accepts a valid signature once", async () => {
    const input = await signedChallenge();
    expect(await verifySiws(db, input, config, now)).toBe(input.address);
    expect(await verifySiws(db, input, config, now)).toBeNull();
  });

  it.each([
    ["another domain", { domain: "evil.example" }],
    ["another chain", { chainId: "mainnet-beta" }],
    ["another statement", { statement: "Approve a transfer" }],
    ["an unknown nonce", { nonce: "made-up" }],
    ["a stretched lifetime", { expirationTime: "2027-01-01T00:00:00.000Z" }],
    ["an unreadable date", { issuedAt: "yesterday" }],
  ])("rejects %s", async (_, overrides) => {
    expect(
      await verifySiws(db, await signedChallenge(wallet(), overrides), config, now),
    ).toBeNull();
  });

  it("rejects an expired message", async () => {
    const input = await signedChallenge();
    const later = new Date(now.getTime() + 6 * 60_000);
    expect(await verifySiws(db, input, config, later)).toBeNull();
  });

  it("rejects a wrong or tampered signature without burning the nonce", async () => {
    const real = await signedChallenge();
    const forged = { message: real.message, signature: wallet().sign(real.message) };
    expect(await verifySiws(db, forged, config, now)).toBeNull();
    expect(await verifySiws(db, { ...real, message: real.message + " " }, config, now)).toBeNull();
    expect(await verifySiws(db, { ...real, signature: "not-base58-0OIl" }, config, now)).toBeNull();
    expect(await verifySiws(db, real, config, now)).toBe(real.address);
  });
});

describe("roles", () => {
  it("requires both the allowlist and staff_role, and fails closed without 2FA", async () => {
    const id = await userId(await resolveSignIn(db, github("1", "Mentor-Login"), null));
    await db.update(s.users).set({ staffRole: "mentor" }).where(eq(s.users.id, id));
    expect((await getViewer(db, id))!.staffRole).toBeNull();

    await db.insert(s.staffAllowlist).values({ githubLogin: "mentor-login", intendedRole: "ta" });
    const viewer = (await getViewer(db, id))!;
    expect(viewer.staffRole).toBe("mentor");
    expect(hasRole(viewer, "mentor")).toBe(false);
    expect(hasRole(viewer, "mentor", { secondFactor: true })).toBe(true);
    expect(hasRole(viewer, "ta", { secondFactor: true })).toBe(true);
  });

  it("does not treat an allowlisted person without staff_role as staff", async () => {
    const id = await userId(await resolveSignIn(db, google("g", "t@example.com"), null));
    await db.insert(s.staffAllowlist).values({ email: "t@example.com", intendedRole: "mentor" });
    expect((await getViewer(db, id))!.staffRole).toBeNull();
  });
});

describe("post-sign-in redirects", () => {
  it.each([
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    undefined,
  ])("rejects %j", (value) => {
    expect(safeCallbackPath(value)).toBe("/dashboard");
  });

  it("keeps site paths", () => {
    expect(safeCallbackPath("/settings/accounts?a=1")).toBe("/settings/accounts?a=1");
  });
});
