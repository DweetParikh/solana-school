/**
 * SPEC §14 phase 3: migrate and seed a fresh database.
 * PGlite is Postgres compiled to WebAssembly, so this needs no database server.
 */
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cohortHero, cohortStat, cohortTheme } from "../lib/content-types";
import * as s from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const options = { discordUrl: "https://discord.gg/example" };

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedDatabase(db, options);
}, 60_000);

afterAll(() => client.close());

const counts = async () => ({
  cohorts: await db.$count(s.cohorts),
  syllabus: await db.$count(s.syllabusItems),
  team: await db.$count(s.teamMembers),
  faqs: await db.$count(s.faqs),
  social: await db.$count(s.socialLinks),
  reviews: await db.$count(s.reviews),
  badges: await db.$count(s.badges),
});

describe("migrations and seed", () => {
  it("seeds the SPEC §12 content", async () => {
    expect(await counts()).toEqual({
      cohorts: 2,
      syllabus: 8,
      team: 4,
      faqs: 8,
      social: 4,
      reviews: 6,
      badges: 5,
    });
  });

  it("can be re-run without duplicating rows or overwriting edits", async () => {
    const before = await counts();
    await db
      .update(s.cohorts)
      .set({ name: "Edited by an admin" })
      .where(eq(s.cohorts.slug, "winter-2027"));

    await seedDatabase(db, options);

    expect(await counts()).toEqual(before);
    const winter = await db.query.cohorts.findFirst({
      where: eq(s.cohorts.slug, "winter-2027"),
    });
    expect(winter?.name).toBe("Edited by an admin");
  });

  it("keeps sample reviews off the public wall", async () => {
    expect(await db.$count(s.reviews, eq(s.reviews.status, "approved"))).toBe(0);
  });

  it("stores jsonb that matches the content schemas", async () => {
    for (const cohort of await db.query.cohorts.findMany()) {
      cohortHero.parse(cohort.hero);
      cohortTheme.parse(cohort.theme);
      cohort.stats.forEach((stat) => cohortStat.parse(stat));
    }
  });

  it("enables row-level security on every table", async () => {
    const { rows } = await db.execute(sql`
      select relname from pg_class
      join pg_namespace on pg_namespace.oid = pg_class.relnamespace
      where nspname = 'public' and relkind = 'r' and not relrowsecurity
    `);
    expect(rows).toEqual([]);
  });

  it("rejects a second waitlist row for the same email with no cohort", async () => {
    const row = { email: "someone@example.com" };
    await db.insert(s.waitlistEmails).values(row);
    await expect(db.insert(s.waitlistEmails).values(row)).rejects.toThrow();
  });
});
