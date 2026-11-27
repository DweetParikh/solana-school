import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { CohortHero, CohortStat, CohortTheme } from "@/lib/content-types";
import { base, timestamptz } from "./columns";
import { users } from "./identity";

export const season = pgEnum("season", ["fall", "winter", "spring", "summer"]);
export const cohortStatus = pgEnum("cohort_status", [
  "upcoming",
  "applications_open",
  "in_session",
  "completed",
]);
export const memberRole = pgEnum("member_role", ["student", "ta", "mentor", "host"]);
export const memberStatus = pgEnum("member_status", ["active", "graduated", "dropped"]);

export const cohorts = pgTable("cohorts", {
  ...base(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  season: season("season").notNull(),
  year: integer("year").notNull(),
  startDate: date("start_date"),
  endDate: date("end_date"),
  days: text("days"),
  sessionMinutes: integer("session_minutes"),
  status: cohortStatus("status").notNull().default("upcoming"),
  applicationsOpenAt: timestamptz("applications_open_at"),
  applicationsCloseAt: timestamptz("applications_close_at"),
  featuredInNav: boolean("featured_in_nav").notNull().default(false),
  navLabel: text("nav_label"),
  navOrder: integer("nav_order").notNull().default(0),
  theme: jsonb("theme").$type<CohortTheme>().notNull(),
  stats: jsonb("stats").$type<CohortStat[]>().notNull().default([]),
  hero: jsonb("hero").$type<CohortHero>().notNull(),
  marqueePhrases: text("marquee_phrases")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  discordRoleId: text("discord_role_id"),
  attendanceThreshold: integer("attendance_threshold").notNull().default(75),
  certificateCollectionAddress: text("certificate_collection_address"),
  badgeCollectionAddress: text("badge_collection_address"),
}).enableRLS();

export const cohortRef = () =>
  uuid("cohort_id")
    .notNull()
    .references(() => cohorts.id, { onDelete: "cascade" });

export const cohortMembers = pgTable(
  "cohort_members",
  {
    ...base(),
    cohortId: cohortRef(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("student"),
    status: memberStatus("status").notNull().default("active"),
    graduatedAt: timestamptz("graduated_at"),
  },
  (t) => [
    unique("cohort_members_unique").on(t.cohortId, t.userId),
    index("cohort_members_user_idx").on(t.userId),
  ],
).enableRLS();
