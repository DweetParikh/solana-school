/** SPEC §3, §4.3 and §4.4: who gets into the staff area. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { staffCan, staffState } from "../lib/admin/access";
import {
  createStaffToken,
  decryptSecret,
  encryptSecret,
  readStaffToken,
  STAFF_COOKIE,
} from "../lib/admin/crypto";
import { matchStaffRoute, staffPathFrom } from "../lib/admin/path-rules";
import { grantStaff, listStaff, revokeStaff, setStaffRole } from "../lib/admin/staff";
import { base32Decode, base32Encode, matchTotp, timeStep, totpCode } from "../lib/admin/totp";
import { getFactor, pendingSecret, resetFactor, verifyStaffCode } from "../lib/admin/two-factor";
import { resolveSignIn } from "../lib/auth/accounts";
import { identityFromOAuth } from "../lib/auth/identity";
import { getViewer } from "../lib/auth/roles";
import * as s from "../lib/db/schema";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const KEY = "test-encryption-key-that-is-long-enough!!";
const now = new Date("2026-11-27T12:00:00Z");

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  await db.delete(s.users);
  await db.delete(s.staffAllowlist);
});
afterAll(() => client.close());

async function githubUser(login: string) {
  const result = await resolveSignIn(
    db,
    identityFromOAuth("github", `id-${login}`, { login }),
    null,
  );
  if ("error" in result) throw new Error(result.error);
  return result.userId;
}

describe("authenticator codes", () => {
  // RFC 6238 appendix B (SHA-1), truncated to 6 digits.
  const secret = base32Encode(Buffer.from("12345678901234567890"));

  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ])("matches the RFC vector at t=%i", (seconds, code) => {
    expect(totpCode(secret, timeStep(new Date(seconds * 1000)))).toBe(code);
  });

  it("round-trips base32 and allows one step of drift only", () => {
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
    const step = timeStep(now);
    expect(matchTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
    expect(matchTotp(secret, totpCode(secret, step - 3), now)).toBeNull();
    expect(matchTotp(secret, "abcdef", now)).toBeNull();
  });

  it("enrols, then refuses to accept the same code twice", async () => {
    const userId = await githubUser("octo");
    const shown = (await pendingSecret(db, userId, KEY))!;
    expect(await pendingSecret(db, userId, KEY)).toBe(shown);
    expect((await getFactor(db, userId))!.secretEncrypted).not.toContain(shown);

    const code = totpCode(shown, timeStep(now));
    expect(await verifyStaffCode(db, userId, "000000", KEY, now)).toBeNull();
    expect(await verifyStaffCode(db, userId, code, KEY, now)).not.toBeNull();
    expect(await verifyStaffCode(db, userId, code, KEY, now)).toBeNull();
    // Once confirmed, the secret is never shown again.
    expect(await pendingSecret(db, userId, KEY)).toBeNull();

    await resetFactor(db, userId);
    expect(await getFactor(db, userId)).toBeUndefined();
  });
});

describe("secrets and the staff cookie", () => {
  it("encrypts, and rejects the wrong key or tampering", () => {
    const sealed = encryptSecret("hello", KEY);
    expect(decryptSecret(sealed, KEY)).toBe("hello");
    expect(() => decryptSecret(sealed, `${KEY}x`)).toThrow();
    expect(() => decryptSecret(sealed.slice(0, -3) + "AAA", KEY)).toThrow();
  });

  it("accepts only an unexpired, untampered token", () => {
    const proof = { userId: "u", factorId: "f", expires: now.getTime() + 1000 };
    const token = createStaffToken(proof, KEY);
    expect(readStaffToken(token, KEY, now)).toEqual(proof);
    expect(readStaffToken(token, "other", now)).toBeNull();
    expect(readStaffToken(token, KEY, new Date(now.getTime() + 2000))).toBeNull();
    const forged = Buffer.from(JSON.stringify({ ...proof, userId: "x" })).toString("base64url");
    expect(readStaffToken(`${forged}.${token.split(".")[1]}`, KEY, now)).toBeNull();
    for (const junk of [undefined, "", "a", "a.b.c"]) {
      expect(readStaffToken(junk, KEY, now)).toBeNull();
    }
  });
});

describe("staff state", () => {
  const factor = { id: "factor", confirmedAt: now };

  it("walks through each step", async () => {
    const userId = await githubUser("lead");
    let viewer = (await getViewer(db, userId))!;
    const proof = { userId, factorId: "factor", expires: Infinity };
    const base = { viewer, provider: "github", factor, proof };

    expect(staffState({ ...base, viewer: null })).toBe("signed_out");
    expect(staffState(base)).toBe("not_authorized");

    await grantStaff(db, { kind: "github", value: "Lead" }, "mentor", null);
    viewer = (await getViewer(db, userId))!;
    const staff = { ...base, viewer };
    expect(staffState({ ...staff, provider: "solana" })).toBe("wrong_provider");
    expect(staffState({ ...staff, provider: undefined })).toBe("wrong_provider");
    expect(staffState({ ...staff, factor: undefined })).toBe("needs_enrolment");
    expect(staffState({ ...staff, proof: null })).toBe("needs_code");
    expect(staffState({ ...staff, proof: { ...proof, userId: "someone-else" } })).toBe(
      "needs_code",
    );
    expect(staffState({ ...staff, proof: { ...proof, factorId: "old" } })).toBe("needs_code");
    expect(staffState(staff)).toBe("ready");
  });

  it("keeps TAs out of mentor-only things", async () => {
    const userId = await githubUser("helper");
    await grantStaff(db, { kind: "github", value: "helper" }, "ta", null);
    const viewer = (await getViewer(db, userId))!;
    expect(staffCan(viewer, "ta")).toBe(true);
    expect(staffCan(viewer, "mentor")).toBe(false);
  });
});

describe("managing staff", () => {
  async function twoStaff() {
    const lead = await githubUser("lead");
    const helper = await githubUser("helper");
    await grantStaff(db, { kind: "github", value: "lead" }, "mentor", null);
    await grantStaff(db, { kind: "github", value: "@Helper" }, "ta", lead);
    const entries = await listStaff(db);
    const entry = (login: string) => entries.find((e) => e.identity.value === login)!.id;
    return { lead, helper, leadEntry: entry("lead"), helperEntry: entry("helper") };
  }

  it("waits for people who haven't signed in", async () => {
    expect(await grantStaff(db, { kind: "email", value: "new@example.com" }, "ta", null)).toBe(0);
  });

  it("won't remove or demote the last mentor, and rolls back", async () => {
    const { lead, leadEntry } = await twoStaff();
    await expect(revokeStaff(db, leadEntry, lead)).rejects.toThrow("no mentor");
    await expect(setStaffRole(db, leadEntry, "ta", lead)).rejects.toThrow("no mentor");
    expect((await getViewer(db, lead))!.staffRole).toBe("mentor");
  });

  it("won't let a mentor remove themselves even when others remain", async () => {
    const { lead, leadEntry, helperEntry } = await twoStaff();
    await setStaffRole(db, helperEntry, "mentor", lead);
    await expect(revokeStaff(db, leadEntry, lead)).rejects.toThrow("your own");
    expect((await getViewer(db, lead))!.staffRole).toBe("mentor");
  });

  it("takes access away immediately on removal", async () => {
    const { lead, helper, helperEntry } = await twoStaff();
    await revokeStaff(db, helperEntry, lead);
    expect((await getViewer(db, helper))!.staffRole).toBeNull();
    const [user] = await db.select().from(s.users).where(eq(s.users.id, helper));
    expect(user!.staffRole).toBeNull();
  });
});

describe("staff address", () => {
  it("accepts one unused segment, and otherwise uses /staff", () => {
    expect(staffPathFrom("/backstage-42")).toBe("/backstage-42");
    for (const bad of [undefined, "staff", "/a/b", "/dashboard", "/", "/Staff"]) {
      expect(staffPathFrom(bad)).toBe("/staff");
    }
  });

  it("hides the default path once a custom one is set", () => {
    expect(matchStaffRoute("/backstage/faq", "/backstage")).toEqual({
      kind: "staff",
      internal: "/staff/faq",
      isLogin: false,
    });
    expect(matchStaffRoute("/staff/login", "/backstage")).toEqual({ kind: "hidden" });
    expect(matchStaffRoute("/staffing", "/staff")).toEqual({ kind: "other" });
  });
});

describe("proxy", () => {
  const secret = "test-secret-that-is-long-enough-for-auth-js";
  let proxy: typeof import("../proxy").proxy;

  beforeAll(async () => {
    vi.stubEnv("AUTH_SECRET", secret);
    vi.stubEnv("STAFF_PATH", "/staff");
    vi.resetModules();
    ({ proxy } = await import("../proxy"));
  });
  afterAll(() => vi.unstubAllEnvs());

  async function visit(pathname: string, cookies: Record<string, string> = {}) {
    const cookie = Object.entries(cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
    const response = await proxy(
      new NextRequest(`http://localhost:3000${pathname}`, { headers: { cookie } }),
    );
    return {
      rewrite: response.headers.get("x-middleware-rewrite"),
      robots: response.headers.get("x-robots-tag"),
      location: response.headers.get("location"),
    };
  }

  const session = (sub: string) => encode({ token: { sub }, secret, salt: "authjs.session-token" });
  const staffCookie = (userId: string) =>
    createStaffToken({ userId, factorId: "f", expires: Date.now() + 60_000 }, secret);

  it("serves the 404 page for staff URLs without both cookies, giving nothing away", async () => {
    const attempts: Record<string, string>[] = [
      {},
      { "authjs.session-token": await session("a") },
      { [STAFF_COOKIE]: staffCookie("a") },
      { "authjs.session-token": await session("a"), [STAFF_COOKIE]: staffCookie("b") },
      { "authjs.session-token": await session("a"), [STAFF_COOKIE]: "forged.token" },
    ];
    for (const cookies of attempts) {
      for (const url of ["/staff", "/staff/faq", "/staff/waitlist/export"]) {
        const result = await visit(url, cookies);
        expect(result.rewrite).toContain("/_no-such-page");
        expect(result.robots).toBeNull();
      }
    }
  });

  it("lets a matching pair through, marked noindex", async () => {
    const result = await visit("/staff/faq", {
      "authjs.session-token": await session("a"),
      [STAFF_COOKIE]: staffCookie("a"),
    });
    expect(result.rewrite).toBeNull();
    expect(result.robots).toBe("noindex, nofollow");
  });

  it("leaves the staff sign-in page reachable, and still guards student pages", async () => {
    expect((await visit("/staff/login")).robots).toBe("noindex, nofollow");
    expect((await visit("/dashboard")).location).toContain("/login?callbackUrl=%2Fdashboard");
    expect((await visit("/faq")).rewrite).toBeNull();
  });
});

describe("every staff entry point checks the role itself", () => {
  const root = path.join(process.cwd(), "app", "staff", "(admin)");
  const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) =>
    /(page\.tsx|route\.ts)$/.test(file),
  );

  it("finds the admin pages", () => expect(files.length).toBeGreaterThanOrEqual(8));

  it.each(files)("%s calls requireStaff", (file) => {
    expect(readFileSync(path.join(root, file), "utf8")).toMatch(/await requireStaff\(/);
  });

  /** The only actions a TA may run. Adding to this list is a permissions decision. */
  const taActions = [
    "addCommentAction",
    "saveSessionAction",
    "deleteSessionAction",
    "saveAttendanceAction",
    "saveAssignmentAction",
    "deleteAssignmentAction",
    "reviewSubmissionAction",
    "refreshSubmissionAction",
    "assignUnmatchedAction",
    "rematchUnmatchedAction",
    "dismissUnmatchedAction",
    "retryEventsAction",
    "addMaterialAction",
    "publishMaterialAction",
    "deleteMaterialAction",
    // A TA may only change their own link: the action checks that after the role.
    "saveCalLinkAction",
  ];

  it("every admin server action checks the role, and only the listed ones admit TAs", () => {
    const bodies = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("actions.ts"))
      .flatMap((file) =>
        readFileSync(path.join(root, file), "utf8")
          .split(/^export async function /m)
          .slice(1),
      );
    expect(bodies.length).toBeGreaterThanOrEqual(14);
    for (const body of bodies) {
      const name = body.slice(0, body.indexOf("("));
      const role = taActions.includes(name) ? "ta" : "mentor";
      // The first role check in the function is the one that guards it.
      expect(/await requireStaff\("(\w+)"\)/.exec(body)?.[1], name).toBe(role);
    }
  });

  it("no admin page sets its own title, which would show even on a 404", () => {
    for (const file of files) {
      expect(readFileSync(path.join(root, file), "utf8")).not.toMatch(/Metadata/);
    }
  });

  it("only the overview and the class-running pages are open to TAs", () => {
    const open = files
      .filter((file) => readFileSync(path.join(root, file), "utf8").includes('requireStaff("ta")'))
      .map((file) => file.split(path.sep).join("/"))
      .sort();
    expect(open).toEqual([
      "applications/[id]/page.tsx",
      "applications/page.tsx",
      "assignments/[id]/page.tsx",
      "assignments/page.tsx",
      "office-hours/page.tsx",
      "page.tsx",
      "sessions/[id]/attendance/page.tsx",
      "sessions/[id]/page.tsx",
      "sessions/page.tsx",
      "students/page.tsx",
      "submissions/[id]/page.tsx",
      "submissions/page.tsx",
      "submissions/unmatched/page.tsx",
    ]);
  });
});
