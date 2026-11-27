/** SPEC §6.15: editing, draft → publish, audit, and what the public then sees. */
import { PGlite } from "@electric-sql/pglite";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteRecord, discardDraft, getDraft, saveDraft, saveRecord } from "../lib/admin/content";
import { toCsv } from "../lib/admin/csv";
import type { FormValues } from "../lib/admin/fields";
import { sniffImage } from "../lib/admin/image-type";
import { findResource, resources } from "../lib/admin/resources";
import * as q from "../lib/db/queries/public";
import * as s from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const now = () => new Date();
let actor: string;
let fallId: string;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedDatabase(db, { discordUrl: "https://discord.gg/example" });
  actor = (await db.insert(s.users).values({ name: "Mentor" }).returning())[0]!.id;
  fallId = (await db.query.cohorts.findFirst({ where: eq(s.cohorts.slug, "fall-2026") }))!.id;
}, 60_000);
afterAll(() => client.close());

const resource = (key: string) => findResource(key)!;

async function create(key: string, values: FormValues) {
  const result = await saveRecord(db, resource(key), null, values, actor);
  if (!result.ok) throw new Error(`${key}: ${JSON.stringify(result.errors)} ${result.message}`);
  return result.id;
}

const lastAudit = async () =>
  (await db.select().from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(1))[0]!;

const post = (overrides: FormValues = {}): FormValues => ({
  title: "Hello",
  slug: "hello",
  excerpt: "",
  body: "**Hi**",
  coverImage: "",
  status: "draft",
  publishAt: "",
  ...overrides,
});

describe("every content type", () => {
  beforeAll(async () => {
    await create("updates", post({ slug: "seeded-for-roundtrip" }));
    await create("alumni", {
      name: "Ada",
      handle: "ada",
      headline: "Building",
      currentRole: "",
      currentCompanyOrProject: "",
      bio: "",
      photoUrl: "",
      links: "GitHub | https://github.com/ada",
      cohortIds: [fallId],
      visible: false,
    });
    await create("showcase", {
      cohortId: fallId,
      title: "Vault",
      tagline: "",
      description: "",
      members: "Zed\nAda",
      videoUrl: "",
      githubUrl: "https://github.com/x/y",
      liveUrl: "",
      imageUrl: "",
      placement: "winner_1",
      colosseum: true,
      status: "draft",
    });
  });

  // The most damaging editor bug is one that silently alters data on save.
  it.each(resources.map((r) => r.key))(
    "%s: opening and saving a record changes nothing",
    async (key) => {
      const items = await resource(key).list(db);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        const before = (await resource(key).load(db, item.id))!;
        const result = await saveRecord(db, resource(key), item.id, before, actor);
        expect(result).toEqual({ ok: true, id: item.id });
        expect(await resource(key).load(db, item.id)).toEqual(before);
        expect((await lastAudit()).diff).toEqual({});
      }
    },
  );
});

describe("publishing", () => {
  it("shows an update only once published, and records the change", async () => {
    const id = await create("updates", post());
    expect(await q.getPost(db, "hello", now())).toBeNull();

    await saveRecord(db, resource("updates"), id, post({ status: "published" }), actor);
    expect((await q.getPost(db, "hello", now()))?.title).toBe("Hello");

    const entry = await lastAudit();
    expect(entry).toMatchObject({ actorId: actor, action: "content.update", entityId: id });
    expect(entry.diff).toMatchObject({ status: { from: "draft", to: "published" } });
  });

  it("keeps a class draft away from the live site until published", async () => {
    const cohorts = resource("cohorts");
    const live = (await cohorts.load(db, fallId))!;
    const edited = { ...live, name: "Fall Class (edited)" };
    expect((await saveDraft(db, cohorts, fallId, edited, actor)).ok).toBe(true);

    const name = async () => (await q.listCohorts(db)).find((c) => c.id === fallId)!.name;
    expect(await name()).toBe("Fall Class 2026");
    expect((await getDraft(db, cohorts, fallId))?.values.name).toBe("Fall Class (edited)");

    await saveRecord(db, cohorts, fallId, edited, actor);
    expect(await name()).toBe("Fall Class (edited)");
    expect(await getDraft(db, cohorts, fallId)).toBeNull();
  });

  it("discards a draft", async () => {
    const cohorts = resource("cohorts");
    await saveDraft(db, cohorts, fallId, (await cohorts.load(db, fallId))!, actor);
    await discardDraft(db, cohorts, fallId, actor);
    expect(await getDraft(db, cohorts, fallId)).toBeNull();
  });

  it("updates homepage copy, with blank fields falling back to the defaults", async () => {
    const homepage = resource("homepage");
    const values = (await homepage.load(db, "main"))!;
    await saveRecord(
      db,
      homepage,
      "main",
      { ...values, statsHeading: "By the numbers", footerText: "" },
      actor,
    );
    const { copy } = await q.getSettings(db);
    expect(copy.statsHeading).toBe("By the numbers");
    expect(copy.footerText).toContain("Discord");
  });

  it("keeps a project member's account link through an edit", async () => {
    const [item] = await resource("showcase").list(db);
    await db
      .update(s.demoProjectMembers)
      .set({ userId: actor })
      .where(eq(s.demoProjectMembers.displayName, "Ada"));
    const values = (await resource("showcase").load(db, item!.id))!;
    await saveRecord(db, resource("showcase"), item!.id, { ...values, members: "Ada\nNew" }, actor);
    const members = await db.select().from(s.demoProjectMembers);
    expect(members.find((m) => m.displayName === "Ada")?.userId).toBe(actor);
    expect(members).toHaveLength(2);
  });

  it("deletes with an audit trail, and refuses to delete classes", async () => {
    const id = await create("faq", {
      question: "Temporary?",
      answer: "Yes",
      order: "99",
      published: true,
    });
    await deleteRecord(db, resource("faq"), id, actor);
    expect(await resource("faq").load(db, id)).toBeNull();
    expect((await lastAudit()).action).toBe("content.delete");

    expect((await deleteRecord(db, resource("cohorts"), fallId, actor)).ok).toBe(false);
    expect(await resource("cohorts").load(db, fallId)).not.toBeNull();
  });
});

describe("validation", () => {
  const errorsFor = async (key: string, values: FormValues): Promise<Record<string, string>> => {
    const result = await saveRecord(db, resource(key), null, values, actor);
    return result.ok ? {} : { ...result.errors, message: result.message };
  };

  it.each([
    ["a bad web address", { slug: "Not A Slug" }, "slug"],
    ["scheduling without a time", { status: "scheduled" }, "publishAt"],
    ["an unsafe image address", { coverImage: "javascript:alert(1)" }, "coverImage"],
    ["an unknown status", { status: "live" }, "status"],
    ["a missing title", { title: "  " }, "title"],
  ])("rejects %s", async (_, overrides, field) => {
    expect(await errorsFor("updates", post({ slug: "v", ...overrides }))).toHaveProperty(field);
  });

  it("explains duplicates and leaves nothing behind", async () => {
    const before = await db.$count(s.posts);
    expect((await errorsFor("updates", post())).message).toContain("already uses");
    expect(await db.$count(s.posts)).toBe(before);
  });

  it("rejects script links in a link list", async () => {
    const values = (await resource("team").load(db, (await resource("team").list(db))[0]!.id))!;
    const errors = await errorsFor("team", {
      ...values,
      name: "Other",
      links: "x | javascript:alert(1)",
    });
    expect(errors).toHaveProperty("links");
  });
});

describe("files in and out", () => {
  it("neutralises spreadsheet formulas in CSV", () => {
    expect(toCsv([["=1+1", 'a,"b"', "+x", "ok@example.com"]])).toBe(
      '\'=1+1,"a,""b""",\'+x,ok@example.com\r\n',
    );
  });

  it("identifies images by content and refuses SVG", () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.type).toBe(
      "image/png",
    );
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("<html>"))).toBeNull();
  });
});
