/** UI_PROMPT §1 and §5: the header label, footer tagline and social links. */
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { saveRecord } from "../lib/admin/content";
import { matchStaffRoute, staffPathFrom } from "../lib/admin/path-rules";
import { findResource } from "../lib/admin/resources";
import { getSettings, listSocialLinks } from "../lib/db/queries/public";
import * as s from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const ORDER = ["x", "youtube", "linkedin", "discord", "instagram"];
let actor: string;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedDatabase(db, { discordUrl: "https://discord.gg/example" });
  const [user] = await db.insert(s.users).values({ name: "Editor" }).returning();
  actor = user!.id;
}, 60_000);
afterAll(() => client.close());

const platforms = async () => (await listSocialLinks(db)).map((link) => link.platform);

describe("social links", () => {
  it("are seeded in the footer's order", async () => {
    expect(await platforms()).toEqual(ORDER);
  });

  it("put YouTube after X when added to an older database with the same number", async () => {
    await db.delete(s.socialLinks);
    const older = ["x", "linkedin", "discord", "instagram"] as const;
    await db
      .insert(s.socialLinks)
      .values(older.map((platform, i) => ({ platform, url: "https://a.example", order: i + 1 })));
    const editor = findResource("social")!;
    const result = await saveRecord(
      db,
      editor,
      null,
      { platform: "youtube", url: "https://www.youtube.com/@school", order: "2", visible: true },
      actor,
    );
    expect(result.ok).toBe(true);
    expect(await platforms()).toEqual(ORDER);
  });

  it("can be hidden and reordered", async () => {
    await db.update(s.socialLinks).set({ visible: false }).where(eq(s.socialLinks.platform, "x"));
    await db.update(s.socialLinks).set({ order: 9 }).where(eq(s.socialLinks.platform, "youtube"));
    expect(await platforms()).toEqual(["linkedin", "discord", "instagram", "youtube"]);
  });
});

describe("header label and footer tagline", () => {
  const homepage = findResource("homepage")!;
  const save = async (changes: Record<string, string>) => {
    const values = { ...(await homepage.load(db, "main"))!, ...changes };
    expect((await saveRecord(db, homepage, "main", values, actor)).ok).toBe(true);
    return getSettings(db);
  };

  it("start with the defaults", async () => {
    const settings = await getSettings(db);
    expect(settings.sublabel).toBe("SCHOOL");
    expect(settings.copy.footerTagline).toBe(
      "Hands-on Solana developer classes by Solana Foundation.",
    );
  });

  it("hide the label when it's saved empty, and keep it hidden", async () => {
    expect((await save({ headerSublabel: "ACADEMY" })).sublabel).toBe("ACADEMY");
    expect((await save({ headerSublabel: "" })).sublabel).toBe("");
    expect((await save({ statsHeading: "Numbers" })).sublabel).toBe("");
  });

  it("fall back to the built-in tagline when it's left empty", async () => {
    expect((await save({ footerTagline: "Our own line." })).copy.footerTagline).toBe(
      "Our own line.",
    );
    expect((await save({ footerTagline: "" })).copy.footerTagline).toContain("Hands-on");
  });
});

describe("new public addresses", () => {
  it("can't be taken over by the staff area", () => {
    for (const taken of ["/privacy", "/terms"]) {
      expect(staffPathFrom(taken)).toBe("/staff");
      expect(matchStaffRoute(taken, "/staff")).toEqual({ kind: "other" });
    }
  });
});
