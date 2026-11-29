/** Updates, syllabus, FAQ, social links and review moderation. */
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "../../db/schema";
import { toDateTimeInput } from "../fields";
import {
  accents,
  cohortOptions,
  dateTime,
  defineResource,
  integer,
  optionalImage,
  options,
  publishedLabel,
  required,
  slug,
  text,
  uuid,
} from "../resource";

const postStatuses = ["draft", "scheduled", "published"] as const;

export const posts = defineResource({
  key: "updates",
  title: "Updates",
  singular: "update",
  canCreate: true,
  canDelete: true,
  fields: async () => [
    { name: "title", label: "Title", type: "text", required: true },
    {
      name: "slug",
      label: "Web address",
      type: "text",
      required: true,
      help: "The end of the link: /updates/your-slug",
    },
    { name: "excerpt", label: "Short summary", type: "textarea" },
    { name: "body", label: "Body (Markdown)", type: "markdown" },
    { name: "coverImage", label: "Cover image", type: "image" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: options(postStatuses),
      required: true,
      help: "Drafts are hidden. Scheduled updates appear at the publish time.",
    },
    { name: "publishAt", label: "Publish time (UTC)", type: "datetime" },
  ],
  schema: z
    .object({
      title: required(),
      slug,
      excerpt: text(500),
      body: text(50_000),
      coverImage: optionalImage,
      status: z.enum(postStatuses),
      publishAt: dateTime,
    })
    .refine((post) => post.status !== "scheduled" || post.publishAt, {
      path: ["publishAt"],
      message: "Scheduled updates need a publish time",
    }),
  list: async (db) =>
    (await db.select().from(s.posts).orderBy(desc(s.posts.createdAt))).map((post) => ({
      id: post.id,
      title: post.title,
      subtitle: `/updates/${post.slug}`,
      status: post.status,
    })),
  load: async (db, id) => {
    const post = await db.query.posts.findFirst({ where: eq(s.posts.id, id) });
    if (!post) return null;
    return {
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      body: post.body,
      coverImage: post.coverImage ?? "",
      status: post.status,
      publishAt: toDateTimeInput(post.publishAt),
    };
  },
  save: async (db, id, data, actorId) => {
    // Publishing without a time means "now"; the date is shown on the site.
    const publishAt = data.publishAt ?? (data.status === "published" ? new Date() : null);
    const values = { ...data, publishAt };
    if (id) {
      await db.update(s.posts).set(values).where(eq(s.posts.id, id));
      return id;
    }
    const [row] = await db
      .insert(s.posts)
      .values({ ...values, authorId: actorId })
      .returning({ id: s.posts.id });
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.posts).where(eq(s.posts.id, id));
  },
});

export const syllabus = defineResource({
  key: "syllabus",
  title: "Syllabus",
  singular: "syllabus item",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    {
      name: "cohortId",
      label: "Class",
      type: "select",
      options: await cohortOptions(db),
      required: true,
    },
    { name: "week", label: "Week", type: "number", required: true },
    {
      name: "order",
      label: "Order within the class",
      type: "number",
      required: true,
      help: "Each item in a class needs its own number.",
    },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "summary", label: "Summary (Markdown)", type: "markdown" },
    { name: "topics", label: "Topics", type: "lines", help: "One per line." },
    { name: "published", label: "Published", type: "checkbox" },
  ],
  schema: z.object({
    cohortId: uuid,
    week: integer(0, 52),
    order: integer(0, 1000),
    title: required(),
    summary: text(),
    topics: z.array(z.string().max(80)).max(20),
    published: z.boolean(),
  }),
  list: async (db) => {
    const rows = await db
      .select({ item: s.syllabusItems, cohort: s.cohorts.name })
      .from(s.syllabusItems)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.syllabusItems.cohortId))
      .orderBy(desc(s.cohorts.year), asc(s.syllabusItems.order));
    return rows.map(({ item, cohort }) => ({
      id: item.id,
      title: item.title,
      subtitle: `${cohort} · Week ${item.week} · #${item.order}`,
      status: publishedLabel(item.published),
    }));
  },
  load: async (db, id) => {
    const item = await db.query.syllabusItems.findFirst({ where: eq(s.syllabusItems.id, id) });
    if (!item) return null;
    return {
      cohortId: item.cohortId,
      week: String(item.week),
      order: String(item.order),
      title: item.title,
      summary: item.summary,
      topics: item.topics.join("\n"),
      published: item.published,
    };
  },
  save: async (db, id, data) => {
    if (id) {
      await db.update(s.syllabusItems).set(data).where(eq(s.syllabusItems.id, id));
      return id;
    }
    const [row] = await db.insert(s.syllabusItems).values(data).returning();
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.syllabusItems).where(eq(s.syllabusItems.id, id));
  },
});

export const faq = defineResource({
  key: "faq",
  title: "FAQ",
  singular: "question",
  canCreate: true,
  canDelete: true,
  fields: async () => [
    { name: "question", label: "Question", type: "text", required: true },
    { name: "answer", label: "Answer (Markdown)", type: "markdown", required: true },
    { name: "order", label: "Order", type: "number", required: true },
    { name: "published", label: "Published", type: "checkbox" },
  ],
  schema: z.object({
    question: required(300),
    answer: required(10_000),
    order: integer(0, 1000),
    published: z.boolean(),
  }),
  list: async (db) =>
    (await db.select().from(s.faqs).orderBy(asc(s.faqs.order))).map((row) => ({
      id: row.id,
      title: row.question,
      status: publishedLabel(row.published),
    })),
  load: async (db, id) => {
    const row = await db.query.faqs.findFirst({ where: eq(s.faqs.id, id) });
    if (!row) return null;
    return {
      question: row.question,
      answer: row.answer,
      order: String(row.order),
      published: row.published,
    };
  },
  save: async (db, id, data) => {
    if (id) {
      await db.update(s.faqs).set(data).where(eq(s.faqs.id, id));
      return id;
    }
    const [row] = await db.insert(s.faqs).values(data).returning();
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.faqs).where(eq(s.faqs.id, id));
  },
});

const platforms = ["x", "youtube", "linkedin", "discord", "instagram"] as const;

export const social = defineResource({
  key: "social",
  title: "Social links",
  singular: "social link",
  canCreate: true,
  canDelete: true,
  fields: async () => [
    {
      name: "platform",
      label: "Platform",
      type: "select",
      options: options(platforms),
      required: true,
    },
    { name: "url", label: "Address", type: "url", required: true },
    { name: "order", label: "Order", type: "number", required: true },
    { name: "visible", label: "Visible in the footer", type: "checkbox" },
  ],
  schema: z.object({
    platform: z.enum(platforms),
    url: z.url({ protocol: /^https?$/, message: "Enter a full http(s) address" }),
    order: integer(0, 100),
    visible: z.boolean(),
  }),
  list: async (db) =>
    (await db.select().from(s.socialLinks).orderBy(asc(s.socialLinks.order))).map((row) => ({
      id: row.id,
      title: row.platform,
      subtitle: row.url,
      status: row.visible ? "published" : "hidden",
    })),
  load: async (db, id) => {
    const row = await db.query.socialLinks.findFirst({ where: eq(s.socialLinks.id, id) });
    if (!row) return null;
    return { platform: row.platform, url: row.url, order: String(row.order), visible: row.visible };
  },
  save: async (db, id, data) => {
    if (id) {
      await db.update(s.socialLinks).set(data).where(eq(s.socialLinks.id, id));
      return id;
    }
    const [row] = await db.insert(s.socialLinks).values(data).returning();
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.socialLinks).where(eq(s.socialLinks.id, id));
  },
});

const reviewStatuses = ["pending", "approved", "rejected"] as const;

export const reviews = defineResource({
  key: "reviews",
  title: "Reviews",
  singular: "review",
  description: "Only approved reviews are public. Featured ones also appear on the homepage.",
  canCreate: true,
  canDelete: true,
  fields: async (db) => [
    {
      name: "status",
      label: "Moderation",
      type: "select",
      options: options(reviewStatuses),
      required: true,
    },
    { name: "featured", label: "Feature on the homepage", type: "checkbox" },
    { name: "body", label: "Review", type: "textarea", required: true },
    { name: "authorName", label: "Name", type: "text", required: true },
    {
      name: "authorSubtitle",
      label: "Cohort line",
      type: "text",
      required: true,
      help: 'For example "Fall 2026" or "Guest lecturer".',
    },
    { name: "cohortId", label: "Class", type: "select", options: await cohortOptions(db) },
    { name: "borderColor", label: "Border colour", type: "select", options: options(accents) },
  ],
  schema: z.object({
    status: z.enum(reviewStatuses),
    featured: z.boolean(),
    body: required(2000),
    authorName: required(100),
    authorSubtitle: required(100),
    cohortId: uuid.nullable(),
    borderColor: z.enum(accents).nullable(),
  }),
  list: async (db) => {
    const rows = await db.select().from(s.reviews).orderBy(desc(s.reviews.createdAt));
    // Pending first: they're the ones waiting on someone.
    return rows
      .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"))
      .map((row) => ({
        id: row.id,
        title: row.authorName,
        subtitle: row.body.slice(0, 120),
        status: row.featured && row.status === "approved" ? "featured" : row.status,
      }));
  },
  load: async (db, id) => {
    const row = await db.query.reviews.findFirst({ where: eq(s.reviews.id, id) });
    if (!row) return null;
    return {
      status: row.status,
      featured: row.featured,
      body: row.body,
      authorName: row.authorName,
      authorSubtitle: row.authorSubtitle,
      cohortId: row.cohortId ?? "",
      borderColor: row.borderColor ?? "",
    };
  },
  save: async (db, id, data) => {
    if (id) {
      await db.update(s.reviews).set(data).where(eq(s.reviews.id, id));
      return id;
    }
    const [row] = await db.insert(s.reviews).values(data).returning();
    return row!.id;
  },
  remove: async (db, id) => {
    await db.delete(s.reviews).where(eq(s.reviews.id, id));
  },
});
