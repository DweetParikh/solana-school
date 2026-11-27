/** What anonymous visitors can and can't read. Runs on in-memory Postgres. */
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as q from "../lib/db/queries/public";
import * as s from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";
import { addToWaitlist, waitlistInput } from "../lib/waitlist";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const now = new Date("2026-11-27T12:00:00Z");
const earlier = new Date("2026-11-01T00:00:00Z");
const later = new Date("2026-12-31T00:00:00Z");
let fallId: string;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedDatabase(db, { discordUrl: "https://discord.gg/example" });
  const fall = await db.query.cohorts.findFirst({ where: eq(s.cohorts.slug, "fall-2026") });
  fallId = fall!.id;
  await db.update(s.cohorts).set({ discordRoleId: "private-role" }).where(eq(s.cohorts.id, fallId));

  await db.insert(s.posts).values([
    { slug: "live", title: "Live", status: "published", publishAt: earlier },
    { slug: "due", title: "Due", status: "scheduled", publishAt: earlier },
    { slug: "draft", title: "Draft", status: "draft" },
    { slug: "future", title: "Future", status: "scheduled", publishAt: later },
    { slug: "embargoed", title: "Embargoed", status: "published", publishAt: later },
  ]);

  await db.insert(s.classSessions).values({
    cohortId: fallId,
    week: 1,
    title: "Kickoff",
    startsAt: earlier,
    durationMin: 90,
    meetUrl: "https://meet.google.com/secret-link",
  });

  const [user] = await db.insert(s.users).values({ email: "private@example.com" }).returning();
  const [profile] = await db
    .insert(s.alumniProfiles)
    .values([
      { handle: "shown", name: "Shown", userId: user!.id, visible: true },
      { handle: "hidden", name: "Hidden", visible: false },
    ])
    .returning();
  await db.insert(s.alumniCohorts).values({ alumniProfileId: profile!.id, cohortId: fallId });

  const projects = await db
    .insert(s.demoProjects)
    .values([
      { cohortId: fallId, title: "Third", status: "published", placement: "winner_3" },
      { cohortId: fallId, title: "First", status: "published", placement: "winner_1" },
      { cohortId: fallId, title: "Entry", status: "published" },
      { cohortId: fallId, title: "Unpublished", status: "submitted", placement: "winner_2" },
    ])
    .returning();
  await db
    .insert(s.demoProjectMembers)
    .values({ projectId: projects[1]!.id, userId: user!.id, displayName: "Shown" });
}, 60_000);

afterAll(() => client.close());

describe("public queries", () => {
  it("only return posts that are live", async () => {
    const slugs = (await q.listPosts(db, now)).map((post) => post.slug);
    expect(slugs.sort()).toEqual(["due", "live"]);
    for (const slug of ["draft", "future", "embargoed"]) {
      expect(await q.getPost(db, slug, now)).toBeNull();
    }
  });

  it("never include Meet links or private cohort fields", async () => {
    const sessions = await q.listPublicSessions(db, fallId);
    expect(sessions).toHaveLength(1);
    expect(JSON.stringify(sessions)).not.toContain("secret-link");
    expect(JSON.stringify(await q.listCohorts(db))).not.toContain("private-role");
  });

  it("only return approved reviews", async () => {
    expect(await q.listApprovedReviews(db)).toEqual([]);
  });

  it("hide unpublished FAQs", async () => {
    expect(await q.listFaqs(db)).toHaveLength(4);
  });

  it("order published projects with winners first", async () => {
    const titles = (await q.listProjects(db, { cohortId: fallId })).map((p) => p.title);
    expect(titles).toEqual(["First", "Third", "Entry"]);
  });

  it("hide invisible alumni and never expose account data", async () => {
    const list = await q.listAlumni(db);
    expect(list).toEqual([
      expect.objectContaining({ handle: "shown", cohorts: ["Fall Class 2026"], isWinner: true }),
    ]);
    expect(await q.getAlumnus(db, "hidden")).toBeNull();
    const profile = await q.getAlumnus(db, "shown");
    expect(JSON.stringify(profile)).not.toContain("private@example.com");
    expect(profile).not.toHaveProperty("userId");
  });
});

describe("waitlist", () => {
  it("normalises the address and ignores repeats and unknown cohorts", async () => {
    const input = waitlistInput.parse({
      email: "  New@Example.COM ",
      cohortId: "00000000-0000-4000-8000-000000000000",
    });
    await addToWaitlist(db, input);
    await addToWaitlist(db, input);
    const rows = await db.select().from(s.waitlistEmails);
    expect(rows).toEqual([
      expect.objectContaining({ email: "new@example.com", cohortId: null, confirmedAt: null }),
    ]);
  });

  it("rejects bad input", () => {
    expect(waitlistInput.safeParse({ email: "not-an-email" }).success).toBe(false);
    expect(waitlistInput.safeParse({ email: "a@b.co", cohortId: "1" }).success).toBe(false);
  });
});
