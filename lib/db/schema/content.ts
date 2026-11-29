/** Rewards, public content, community and ops tables. */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { LinkItem } from "@/lib/content-types";
import { base, timestamptz } from "./columns";
import { cohortRef, cohorts } from "./cohorts";
import { users } from "./identity";

const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const optionalUser = (name = "user_id") =>
  uuid(name).references(() => users.id, { onDelete: "set null" });
const links = () => jsonb("links").$type<LinkItem[]>().notNull().default([]);

export const mintStatus = pgEnum("mint_status", [
  "queued",
  "uploading",
  "minting",
  "minted",
  "failed",
]);
export const postStatus = pgEnum("post_status", ["draft", "scheduled", "published"]);
export const teamGroup = pgEnum("team_group", ["host", "ta", "mentor", "guest"]);
export const socialPlatform = pgEnum("social_platform", [
  "x",
  "youtube",
  "linkedin",
  "discord",
  "instagram",
]);
export const accentColor = pgEnum("accent_color", ["cream", "green", "yellow", "orange", "purple"]);
export const placement = pgEnum("placement", [
  "winner_1",
  "winner_2",
  "winner_3",
  "honorable_mention",
  "none",
]);
export const projectStatus = pgEnum("project_status", ["draft", "submitted", "published"]);
export const reviewStatus = pgEnum("review_status", ["pending", "approved", "rejected"]);

// Rewards
export const certificates = pgTable(
  "certificates",
  {
    ...base(),
    cohortId: cohortRef(),
    userId: userRef(),
    wallet: text("wallet").notNull(),
    status: mintStatus("status").notNull().default("queued"),
    metadataUri: text("metadata_uri"),
    imageUri: text("image_uri"),
    assetAddress: text("asset_address"),
    txSignature: text("tx_signature"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [unique("certificates_unique").on(t.cohortId, t.userId)],
).enableRLS();

export const badges = pgTable("badges", {
  ...base(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url"),
  points: integer("points").notNull().default(0),
  isNft: boolean("is_nft").notNull().default(false),
  rule: jsonb("rule").$type<Record<string, unknown>>(),
}).enableRLS();

export const userBadges = pgTable(
  "user_badges",
  {
    ...base(),
    badgeId: uuid("badge_id")
      .notNull()
      .references(() => badges.id, { onDelete: "cascade" }),
    userId: userRef(),
    cohortId: cohortRef(),
    awardedBy: optionalUser("awarded_by"),
    assetAddress: text("asset_address"),
    mintStatus: mintStatus("mint_status"),
  },
  (t) => [unique("user_badges_unique").on(t.badgeId, t.userId, t.cohortId)],
).enableRLS();

export const pointsLedger = pgTable(
  "points_ledger",
  {
    ...base(),
    userId: userRef(),
    cohortId: cohortRef(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    refType: text("ref_type").notNull(),
    refId: uuid("ref_id").notNull(),
  },
  (t) => [
    // The same event can never award points twice.
    unique("points_ledger_ref_unique").on(t.userId, t.refType, t.refId),
    index("points_ledger_cohort_idx").on(t.cohortId),
  ],
).enableRLS();

// Content
export const posts = pgTable(
  "posts",
  {
    ...base(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    body: text("body").notNull().default(""),
    coverImage: text("cover_image"),
    status: postStatus("status").notNull().default("draft"),
    publishAt: timestamptz("publish_at"),
    authorId: optionalUser("author_id"),
    postToDiscord: boolean("post_to_discord").notNull().default(false),
  },
  (t) => [index("posts_publish_idx").on(t.status, t.publishAt)],
).enableRLS();

export const faqs = pgTable("faqs", {
  ...base(),
  question: text("question").notNull().unique(),
  answer: text("answer").notNull(),
  order: integer("order").notNull().default(0),
  published: boolean("published").notNull().default(false),
}).enableRLS();

export const teamMembers = pgTable(
  "team_members",
  {
    ...base(),
    /** null = evergreen */
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
    userId: optionalUser(),
    name: text("name").notNull(),
    roleLine: text("role_line").notNull(),
    group: teamGroup("group").notNull(),
    bio: text("bio").notNull().default(""),
    photoUrl: text("photo_url"),
    ringColor: accentColor("ring_color").notNull().default("purple"),
    order: integer("order").notNull().default(0),
    links: links(),
    published: boolean("published").notNull().default(false),
  },
  (t) => [unique("team_members_unique").on(t.cohortId, t.name).nullsNotDistinct()],
).enableRLS();

export const socialLinks = pgTable("social_links", {
  ...base(),
  platform: socialPlatform("platform").notNull().unique(),
  url: text("url").notNull(),
  order: integer("order").notNull().default(0),
  visible: boolean("visible").notNull().default(true),
}).enableRLS();

export const siteSettings = pgTable("site_settings", {
  ...base(),
  key: text("key").notNull().unique(),
  value: jsonb("value").$type<unknown>().notNull(),
}).enableRLS();

// Community
export const demoProjects = pgTable(
  "demo_projects",
  {
    ...base(),
    cohortId: cohortRef(),
    title: text("title").notNull(),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    videoUrl: text("video_url"),
    githubUrl: text("github_url"),
    liveUrl: text("live_url"),
    imageUrl: text("image_url"),
    placement: placement("placement").notNull().default("none"),
    colosseum: boolean("colosseum").notNull().default(false),
    status: projectStatus("status").notNull().default("draft"),
  },
  (t) => [index("demo_projects_cohort_idx").on(t.cohortId, t.status)],
).enableRLS();

export const demoProjectMembers = pgTable(
  "demo_project_members",
  {
    ...base(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => demoProjects.id, { onDelete: "cascade" }),
    userId: optionalUser(),
    displayName: text("display_name").notNull(),
  },
  (t) => [index("demo_project_members_project_idx").on(t.projectId)],
).enableRLS();

export const alumniProfiles = pgTable("alumni_profiles", {
  ...base(),
  /** null for alumni of cohorts that predate the site */
  userId: optionalUser().unique(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  headline: text("headline").notNull().default(""),
  currentRole: text("current_role"),
  currentCompanyOrProject: text("current_company_or_project"),
  bio: text("bio").notNull().default(""),
  links: links(),
  photoUrl: text("photo_url"),
  visible: boolean("visible").notNull().default(false),
}).enableRLS();

/**
 * Not in SPEC §7, but §6.9 needs it: alumni without a user account have no
 * `cohort_members` row, so their cohorts are recorded here.
 */
export const alumniCohorts = pgTable(
  "alumni_cohorts",
  {
    ...base(),
    alumniProfileId: uuid("alumni_profile_id")
      .notNull()
      .references(() => alumniProfiles.id, { onDelete: "cascade" }),
    cohortId: cohortRef(),
  },
  (t) => [unique("alumni_cohorts_unique").on(t.alumniProfileId, t.cohortId)],
).enableRLS();

export const reviews = pgTable(
  "reviews",
  {
    ...base(),
    userId: optionalUser(),
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    authorSubtitle: text("author_subtitle").notNull(),
    body: text("body").notNull(),
    status: reviewStatus("status").notNull().default("pending"),
    featured: boolean("featured").notNull().default(false),
    borderColor: accentColor("border_color"),
  },
  // One review per user per cohort; admin-entered rows (null user) are unrestricted.
  (t) => [
    unique("reviews_user_cohort_unique").on(t.userId, t.cohortId),
    index("reviews_status_idx").on(t.status),
  ],
).enableRLS();

// Ops
export const emailStatus = pgEnum("email_status", [
  "queued",
  "sending",
  "sent",
  /** No email service in development: the message was printed to the terminal instead. */
  "logged",
  "failed",
  "cancelled",
]);

/**
 * Not in SPEC §7. Every email is recorded before it is sent, so the same one can never be
 * queued twice, a failure can be retried, and staff can see what happened (§13).
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    ...base(),
    /** Identifies the reason for sending, e.g. "application-received:<id>". */
    dedupeKey: text("dedupe_key").notNull().unique(),
    toEmail: text("to_email").notNull(),
    template: text("template").notNull(),
    props: jsonb("props").$type<Record<string, unknown>>().notNull(),
    status: emailStatus("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    sentAt: timestamptz("sent_at"),
  },
  (t) => [index("email_outbox_status_idx").on(t.status, t.createdAt)],
).enableRLS();

/**
 * Not in SPEC §7, but §6.15 needs it: unpublished changes to content that is already
 * live and has no publish flag of its own (classes and the homepage).
 */
export const contentDrafts = pgTable(
  "content_drafts",
  {
    ...base(),
    resource: text("resource").notNull(),
    recordId: text("record_id").notNull(),
    values: jsonb("values").$type<Record<string, string | string[] | boolean>>().notNull(),
    authorId: optionalUser("author_id"),
  },
  (t) => [unique("content_drafts_unique").on(t.resource, t.recordId)],
).enableRLS();

export const auditLog = pgTable(
  "audit_log",
  {
    ...base(),
    actorId: optionalUser("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    ip: text("ip"),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
).enableRLS();

export const webhookEvents = pgTable("webhook_events", {
  ...base(),
  source: text("source").notNull(),
  deliveryId: text("delivery_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").$type<unknown>().notNull(),
  processedAt: timestamptz("processed_at"),
  /** What processing did, in words staff can read. */
  outcome: text("outcome"),
  error: text("error"),
}).enableRLS();
