/** Classes (cohorts) and the homepage. Both support draft → preview → publish. */
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { cohortTheme } from "../../content-types";
import { headerSublabel, parseSiteCopy, siteCopySchema, type SiteCopy } from "../../site-copy";
import * as s from "../../db/schema";
import type { Db } from "../../db/queries/public";
import { joinColumns, splitColumns, toDateTimeInput, type Field } from "../fields";
import {
  accents,
  cohortOptions,
  dateOnly,
  dateTime,
  defineResource,
  integer,
  nullableText,
  options,
  required,
  slug,
  text,
  uuid,
} from "../resource";

const seasons = cohortTheme.shape.season.options;
const statuses = ["upcoming", "applications_open", "in_session", "completed"] as const;

const statLines = z.array(z.string()).transform((lines, ctx) =>
  lines.map((line) => {
    const [value, label, color] = splitColumns(line);
    const accent = z
      .enum(accents)
      .optional()
      .safeParse(color || undefined);
    if (!value || !label || !accent.success) {
      ctx.addIssue({
        code: "custom",
        message: `Write "value | label", plus an optional colour (problem: ${line})`,
      });
    }
    return { value: value ?? "", label: label ?? "", color: accent.data };
  }),
);

const heroText = (max = 200) => z.string().max(max).nullable();

const cohortSchema = z
  .object({
    name: required(100),
    slug,
    season: z.enum(seasons),
    year: integer(2000, 2100),
    status: z.enum(statuses),
    startDate: dateOnly,
    endDate: dateOnly,
    days: nullableText(60),
    sessionMinutes: integer(1, 600).nullable(),
    applicationsOpenAt: dateTime,
    applicationsCloseAt: dateTime,
    attendanceThreshold: integer(0, 100),
    featuredInNav: z.boolean(),
    navLabel: nullableText(40),
    navOrder: integer(0, 100),
    themeSeason: z.enum(seasons),
    discordRoleId: nullableText(40),
    heroTag: required(120),
    heroHeadline: required(120),
    heroHighlight: heroText(60),
    heroStateLine: heroText(),
    heroSubtext: heroText(500),
    applyOpenLabel: heroText(60),
    applyClosedLabel: heroText(60),
    discordLabel: heroText(60),
    blobLabel: heroText(80),
    statsNote: heroText(300),
    stats: statLines,
    marqueePhrases: z.array(z.string().max(60)).max(20),
  })
  .refine((c) => !c.startDate || !c.endDate || c.startDate <= c.endDate, {
    path: ["endDate"],
    message: "The end date is before the start date",
  })
  .refine(
    (c) =>
      !c.applicationsOpenAt ||
      !c.applicationsCloseAt ||
      c.applicationsOpenAt < c.applicationsCloseAt,
    { path: ["applicationsCloseAt"], message: "Applications close before they open" },
  );

export type CohortInput = z.infer<typeof cohortSchema>;

/** Form data → database columns. The preview uses this too. */
export function cohortColumns(data: CohortInput) {
  const {
    themeSeason,
    heroTag,
    heroHeadline,
    heroHighlight,
    heroStateLine,
    heroSubtext,
    applyOpenLabel,
    applyClosedLabel,
    discordLabel,
    blobLabel,
    statsNote,
    ...columns
  } = data;
  const some = (value: string | null) => value ?? undefined;
  return {
    ...columns,
    theme: { season: themeSeason },
    hero: {
      tag: heroTag,
      headline: heroHeadline,
      highlight: some(heroHighlight),
      stateLine: some(heroStateLine),
      subtext: some(heroSubtext),
      applyOpenLabel: some(applyOpenLabel),
      applyClosedLabel: some(applyClosedLabel),
      discordLabel: some(discordLabel),
      blobLabel: some(blobLabel),
      statsNote: some(statsNote),
    },
  };
}

const field = (
  name: string,
  label: string,
  type: "text" | "textarea" | "number" | "checkbox" | "date" | "datetime" | "lines" = "text",
  extra: { required?: boolean; help?: string } = {},
): Field => ({ name, label, type, ...extra });

export const cohorts = defineResource({
  key: "cohorts",
  title: "Classes",
  singular: "class",
  description:
    "Each class has its own page, hero, countdown, stats and marquee. Classes can't be deleted, because that would erase their students' records.",
  canCreate: true,
  drafts: true,
  fields: async () => [
    field("name", "Name", "text", { required: true }),
    field("slug", "Web address", "text", {
      required: true,
      help: "The end of the link: /class/your-slug. Changing it breaks old links.",
    }),
    { name: "season", label: "Season", type: "select", options: options(seasons), required: true },
    field("year", "Year", "number", { required: true }),
    { name: "status", label: "Status", type: "select", options: options(statuses), required: true },
    field("startDate", "Start date", "date"),
    field("endDate", "End date", "date"),
    field("days", "Days", "text", { help: 'For example "Mon / Wed / Fri".' }),
    field("sessionMinutes", "Minutes per session", "number"),
    field("applicationsOpenAt", "Applications open (UTC)", "datetime", {
      help: "The countdown targets this, or the start date if empty.",
    }),
    field("applicationsCloseAt", "Applications close (UTC)", "datetime"),
    field("attendanceThreshold", "Attendance needed for a certificate (%)", "number", {
      required: true,
    }),
    field("featuredInNav", "Show as a tab in the header", "checkbox"),
    field("navLabel", "Tab label"),
    field("navOrder", "Tab order", "number", { required: true }),
    {
      name: "themeSeason",
      label: "Sticker theme",
      type: "select",
      options: options(seasons),
      required: true,
    },
    field("discordRoleId", "Discord role ID"),
    field("heroTag", "Hero: yellow tag", "text", { required: true }),
    field("heroHeadline", "Hero: headline", "textarea", {
      required: true,
      help: "A new line here is a new line on the page.",
    }),
    field("heroHighlight", "Hero: green word(s)"),
    field("heroStateLine", "Hero: state line while upcoming"),
    field("heroSubtext", "Hero: subtext", "textarea"),
    field("applyOpenLabel", "Apply button while open"),
    field("applyClosedLabel", "Apply button while closed"),
    field("discordLabel", "Discord button"),
    field("blobLabel", "Green sticker text", "textarea"),
    field("stats", "Class in numbers", "lines", {
      help: 'One per line, as "21 | Live sessions | green". The colour is optional.',
    }),
    field("statsNote", "Note under the numbers"),
    field("marqueePhrases", "Marquee phrases", "lines", { help: "One per line." }),
  ],
  schema: cohortSchema,
  list: async (db) =>
    (await db.select().from(s.cohorts).orderBy(desc(s.cohorts.year))).map((row) => ({
      id: row.id,
      title: row.name,
      subtitle: `/class/${row.slug}${row.featuredInNav ? " · in header" : ""}`,
      status: row.status,
    })),
  load: async (db, id) => {
    const row = await db.query.cohorts.findFirst({ where: eq(s.cohorts.id, id) });
    if (!row) return null;
    const { hero } = row;
    return {
      name: row.name,
      slug: row.slug,
      season: row.season,
      year: String(row.year),
      status: row.status,
      startDate: row.startDate ?? "",
      endDate: row.endDate ?? "",
      days: row.days ?? "",
      sessionMinutes: row.sessionMinutes?.toString() ?? "",
      applicationsOpenAt: toDateTimeInput(row.applicationsOpenAt),
      applicationsCloseAt: toDateTimeInput(row.applicationsCloseAt),
      attendanceThreshold: String(row.attendanceThreshold),
      featuredInNav: row.featuredInNav,
      navLabel: row.navLabel ?? "",
      navOrder: String(row.navOrder),
      themeSeason: row.theme.season,
      discordRoleId: row.discordRoleId ?? "",
      heroTag: hero.tag,
      heroHeadline: hero.headline,
      heroHighlight: hero.highlight ?? "",
      heroStateLine: hero.stateLine ?? "",
      heroSubtext: hero.subtext ?? "",
      applyOpenLabel: hero.applyOpenLabel ?? "",
      applyClosedLabel: hero.applyClosedLabel ?? "",
      discordLabel: hero.discordLabel ?? "",
      blobLabel: hero.blobLabel ?? "",
      statsNote: hero.statsNote ?? "",
      stats: row.stats.map((st) => joinColumns(st.value, st.label, st.color)).join("\n"),
      marqueePhrases: row.marqueePhrases.join("\n"),
    };
  },
  save: async (db, id, data) => {
    const values = cohortColumns(data);
    if (id) {
      await db.update(s.cohorts).set(values).where(eq(s.cohorts.id, id));
      return id;
    }
    const [row] = await db.insert(s.cohorts).values(values).returning();
    return row!.id;
  },
});

// Homepage: which classes are featured, plus all copy not tied to one class.
type CopyKey = Exclude<keyof SiteCopy, "flow">;
const copyKeys = Object.keys(siteCopySchema.shape).filter((key) => key !== "flow") as CopyKey[];

const humanise = (key: string) => {
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1).replace("cta", "Button card:");
};

const flowLines = z.array(z.string()).transform((lines, ctx) =>
  lines.map((line) => {
    const [title, when, description, pill] = splitColumns(line);
    if (!title || !when || !description) {
      ctx.addIssue({
        code: "custom",
        message: `Write "title | when | description" (problem: ${line})`,
      });
    }
    return {
      title: title ?? "",
      when: when ?? "",
      description: description ?? "",
      pill: pill || undefined,
    };
  }),
);

const homepageSchema = z.object({
  nextCohort: uuid,
  currentCohort: uuid,
  flow: flowLines,
  headerSublabel: text(20),
  ...(Object.fromEntries(copyKeys.map((key) => [key, text(500)])) as Record<
    CopyKey,
    ReturnType<typeof text>
  >),
});

async function readSettings(db: Db) {
  const rows = await db.select().from(s.siteSettings);
  const get = (key: string) => rows.find((row) => row.key === key)?.value;
  const pointers = (get("cohort_pointers") ?? {}) as { next?: string; current?: string };
  return {
    pointers,
    copy: parseSiteCopy(get("site_copy")),
    sublabel: headerSublabel(get("header_sublabel")),
  };
}

async function writeSetting(db: Db, key: string, value: unknown) {
  await db
    .insert(s.siteSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: s.siteSettings.key, set: { value, updatedAt: new Date() } });
}

export const homepage = defineResource({
  key: "homepage",
  title: "Homepage & copy",
  singular: "homepage",
  description:
    "The homepage hero, countdown, stats and marquee come from the “next” class: edit those under Classes.",
  singleton: true,
  drafts: true,
  fields: async (db) => {
    const cohortList = await cohortOptions(db);
    return [
      {
        name: "nextCohort",
        label: "Next class (shown on the homepage)",
        type: "select",
        options: cohortList,
        required: true,
      },
      {
        name: "currentCohort",
        label: "Current class (syllabus, people, past classes)",
        type: "select",
        options: cohortList,
        required: true,
      },
      field("headerSublabel", "Label after the header logo", "text", {
        help: "Leave empty to hide it.",
      }),
      field("flow", "How class works: steps", "lines", {
        help: 'One step per line, as "title | when | description", plus an optional pill.',
      }),
      ...copyKeys.map((key) =>
        field(
          key,
          humanise(key),
          /Headline|Heading|Intro|Subtext|footer/.test(key) ? "textarea" : "text",
          { help: "Leave empty to use the built-in text." },
        ),
      ),
    ];
  },
  schema: homepageSchema,
  list: async () => [{ id: "main", title: "Homepage & copy" }],
  load: async (db) => {
    const { pointers, copy, sublabel } = await readSettings(db);
    const rows = await db.select({ id: s.cohorts.id, slug: s.cohorts.slug }).from(s.cohorts);
    const idFor = (slugValue?: string) => rows.find((row) => row.slug === slugValue)?.id ?? "";
    return {
      nextCohort: idFor(pointers.next),
      currentCohort: idFor(pointers.current),
      headerSublabel: sublabel,
      flow: copy.flow.map((f) => joinColumns(f.title, f.when, f.description, f.pill)).join("\n"),
      ...Object.fromEntries(copyKeys.map((key) => [key, copy[key]])),
    };
  },
  save: async (db, _, { nextCohort, currentCohort, headerSublabel: label, ...copy }) => {
    const rows = await db.select({ id: s.cohorts.id, slug: s.cohorts.slug }).from(s.cohorts);
    const slugFor = (id: string) => {
      const row = rows.find((cohort) => cohort.id === id);
      if (!row) throw new Error("Unknown class");
      return row.slug;
    };
    await writeSetting(db, "cohort_pointers", {
      next: slugFor(nextCohort),
      current: slugFor(currentCohort),
    });
    // Saved even when empty, which is how the label is hidden.
    await writeSetting(db, "header_sublabel", label);
    // Blank fields are left out, so the built-in text applies.
    const filled = Object.entries(copy).filter(([, value]) => value.length > 0);
    await writeSetting(db, "site_copy", Object.fromEntries(filled));
    return "main";
  },
});
