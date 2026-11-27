/**
 * Real Auth.js requests (CSRF, cookies, callbacks) against in-memory Postgres.
 * Only GitHub's own servers are faked.
 */
import { Auth } from "@auth/core";
import { PGlite } from "@electric-sql/pglite";
import { ed25519 } from "@noble/curves/ed25519.js";
import bs58 from "bs58";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildAuthConfig, type AuthDeps } from "../lib/auth/config";
import { createSiwsChallenge } from "../lib/auth/siws";
import { formatSiwsMessage } from "../lib/auth/siws-message";
import * as s from "../lib/db/schema";

const ORIGIN = "http://localhost:3000";
const client = new PGlite();
const db = drizzle(client, { schema: s });
const deps: AuthDeps = {
  getDb: () => db,
  secret: "test-secret-that-is-long-enough-for-auth-js",
  siws: { domain: "localhost:3000", chainId: "devnet" },
  oauth: { github: { clientId: "id", clientSecret: "secret" } },
  withinLoginLimit: async () => true,
};

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/login/oauth/access_token")) {
      return Response.json({ access_token: "token", token_type: "bearer" });
    }
    if (url.endsWith("/user/emails")) {
      return Response.json([{ email: "unverified@example.com", primary: true, verified: false }]);
    }
    if (url.endsWith("/user")) {
      return Response.json({ id: 4242, login: "octo", name: "Octo", email: null });
    }
    throw new Error(`unexpected request to ${url}`);
  });
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
  return client.close();
});

/** A minimal cookie jar around the Auth.js handler. */
function browser() {
  const jar = new Map<string, string>();
  async function send(path: string, form?: Record<string, string>) {
    const request = new Request(`${ORIGIN}/api/auth/${path}`, {
      method: form ? "POST" : "GET",
      headers: {
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(form && { "content-type": "application/x-www-form-urlencoded" }),
      },
      body: form && new URLSearchParams(form).toString(),
    });
    const response = await Auth(request, {
      ...buildAuthConfig(deps, request.clone()),
      basePath: "/api/auth",
      trustHost: true,
      logger: { error: () => {} },
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const eq = pair!.indexOf("=");
      const [name, value] = [pair!.slice(0, eq), pair!.slice(eq + 1)];
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return response;
  }
  const csrf = async () => ((await (await send("csrf")).json()) as { csrfToken: string }).csrfToken;
  const session = async () =>
    (await (await send("session")).json()) as { user?: { id: string; name: string } } | null;

  return {
    session,
    /** `signingKey` differs from `secretKey` to forge a signature. */
    async walletSignIn(secretKey: Uint8Array, signingKey = secretKey) {
      const challenge = await createSiwsChallenge(db, deps.siws, new Date());
      const message = formatSiwsMessage({
        ...challenge,
        address: bs58.encode(ed25519.getPublicKey(secretKey)),
      });
      const signature = bs58.encode(ed25519.sign(new TextEncoder().encode(message), signingKey));
      const response = await send("callback/solana", {
        csrfToken: await csrf(),
        message,
        signature,
      });
      return response.headers.get("location") ?? "";
    },
    async githubSignIn() {
      const start = await send("signin/github", { csrfToken: await csrf() });
      const state = new URL(start.headers.get("location")!).searchParams.get("state");
      const done = await send(`callback/github?code=abc${state ? `&state=${state}` : ""}`);
      return done.headers.get("location") ?? "";
    },
  };
}

describe("Auth.js sign-in flows", () => {
  it("puts our database user id in the session after a wallet sign-in", async () => {
    const b = browser();
    expect(await b.session()).toBeNull();
    expect(await b.walletSignIn(ed25519.utils.randomSecretKey())).not.toContain("error");

    const session = await b.session();
    const [account] = await db.select().from(s.accounts);
    expect(session?.user?.id).toBe(account!.userId);
    expect(session?.user).not.toHaveProperty("email");
  });

  it("links GitHub onto the signed-in user, then signs in with it alone", async () => {
    await db.delete(s.users);
    const b = browser();
    await b.walletSignIn(ed25519.utils.randomSecretKey());
    const id = (await b.session())!.user!.id;

    expect(await b.githubSignIn()).not.toContain("error");
    expect((await b.session())?.user?.id).toBe(id);
    expect(await db.$count(s.users)).toBe(1);
    expect(await db.$count(s.accounts)).toBe(2);
    // GitHub's email isn't trusted, so it isn't stored (SPEC §4.1).
    expect((await db.select().from(s.users))[0]!.email).toBeNull();

    const fresh = browser();
    await fresh.githubSignIn();
    expect((await fresh.session())?.user?.id).toBe(id);
  });

  it("won't move an account to another signed-in user", async () => {
    await db.delete(s.users);
    await browser().githubSignIn();

    const other = browser();
    await other.walletSignIn(ed25519.utils.randomSecretKey());
    const id = (await other.session())!.user!.id;

    expect(await other.githubSignIn()).toContain("/settings/accounts?error=AccountInUse");
    expect((await other.session())?.user?.id).toBe(id);
  });

  it("creates no session or user for a forged signature", async () => {
    await db.delete(s.users);
    const b = browser();
    const location = await b.walletSignIn(
      ed25519.utils.randomSecretKey(),
      ed25519.utils.randomSecretKey(),
    );
    expect(location).toContain("code=InvalidSignature");
    expect(await b.session()).toBeNull();
    expect(await db.$count(s.users)).toBe(0);
  });
});
