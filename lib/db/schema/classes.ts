/** Admissions, live sessions and coursework. */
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
import { base, timestamptz } from "./columns";
import { cohortRef, cohorts } from "./cohorts";
import { users } from "./identity";

const userRef = (name = "user_id") =>
  uuid(name)
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const staffRef = (name: string) => uuid(name).references(() => users.id, { onDelete: "set null" });

export const applicationStatus = pgEnum("application_status", [
  "draft",
  "submitted",
  "under_review",
  "accepted",
  "waitlisted",
  "rejected",
]);
export const materialKind = pgEnum("material_kind", ["slides", "code", "link", "file"]);
export const attendanceStatus = pgEnum("attendance_status", ["present", "absent", "excused"]);
export const attendanceMethod = pgEnum("attendance_method", ["self", "ta"]);
export const submissionStatus = pgEnum("submission_status", [
  "pending_review",
  "changes_requested",
  "approved",
  "closed",
]);
export const feedbackKind = pgEnum("feedback_kind", ["approved", "changes_requested", "comment"]);

export const applications = pgTable(
  "applications",
  {
    ...base(),
    cohortId: cohortRef(),
    userId: userRef(),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
    status: applicationStatus("status").notNull().default("draft"),
    decidedBy: staffRef("decided_by"),
    decidedAt: timestamptz("decided_at"),
    /** When it was first sent in. Null while still a draft. */
    submittedAt: timestamptz("submitted_at"),
  },
  (t) => [unique("applications_unique").on(t.cohortId, t.userId)],
).enableRLS();

export const applicationComments = pgTable(
  "application_comments",
  {
    ...base(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    authorId: staffRef("author_id"),
    body: text("body").notNull(),
  },
  (t) => [index("application_comments_application_idx").on(t.applicationId)],
).enableRLS();

export const waitlistEmails = pgTable(
  "waitlist_emails",
  {
    ...base(),
    email: text("email").notNull(),
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("homepage"),
    confirmedAt: timestamptz("confirmed_at"),
    unsubscribedAt: timestamptz("unsubscribed_at"),
  },
  (t) => [unique("waitlist_emails_unique").on(t.email, t.cohortId).nullsNotDistinct()],
).enableRLS();

export const classSessions = pgTable(
  "class_sessions",
  {
    ...base(),
    cohortId: cohortRef(),
    week: integer("week").notNull(),
    title: text("title").notNull(),
    startsAt: timestamptz("starts_at").notNull(),
    durationMin: integer("duration_min").notNull(),
    /** The zone staff scheduled it in, so editing shows the time they typed. */
    timezone: text("timezone").notNull().default("UTC"),
    /** Never select this in public queries. */
    meetUrl: text("meet_url"),
    isDemoDay: boolean("is_demo_day").notNull().default(false),
    summary: text("summary"),
  },
  (t) => [index("class_sessions_cohort_idx").on(t.cohortId, t.startsAt)],
).enableRLS();

export const sessionMaterials = pgTable(
  "session_materials",
  {
    ...base(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "cascade" }),
    kind: materialKind("kind").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    storagePath: text("storage_path"),
    published: boolean("published").notNull().default(false),
  },
  (t) => [index("session_materials_session_idx").on(t.sessionId)],
).enableRLS();

export const attendance = pgTable(
  "attendance",
  {
    ...base(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "cascade" }),
    userId: userRef(),
    status: attendanceStatus("status").notNull(),
    method: attendanceMethod("method").notNull(),
    markedBy: staffRef("marked_by"),
    checkedInAt: timestamptz("checked_in_at"),
  },
  (t) => [
    unique("attendance_unique").on(t.sessionId, t.userId),
    index("attendance_user_idx").on(t.userId),
  ],
).enableRLS();

export const syllabusItems = pgTable(
  "syllabus_items",
  {
    ...base(),
    cohortId: cohortRef(),
    order: integer("order").notNull(),
    week: integer("week").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    topics: text("topics").array().notNull().default([]),
    published: boolean("published").notNull().default(false),
  },
  (t) => [unique("syllabus_items_order_unique").on(t.cohortId, t.order)],
).enableRLS();

export const assignments = pgTable(
  "assignments",
  {
    ...base(),
    cohortId: cohortRef(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    brief: text("brief").notNull().default(""),
    repoFullName: text("repo_full_name"),
    templateRepo: text("template_repo"),
    dueAt: timestamptz("due_at"),
    /** The zone staff set the due time in. */
    dueTimezone: text("due_timezone").notNull().default("UTC"),
    required: boolean("required").notNull().default(true),
    points: integer("points").notNull().default(0),
    published: boolean("published").notNull().default(false),
  },
  (t) => [unique("assignments_slug_unique").on(t.cohortId, t.slug)],
).enableRLS();

export const submissions = pgTable(
  "submissions",
  {
    ...base(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    userId: userRef(),
    /** Where the pull request is ("owner/name", lowercase). The assignment's may change. */
    repoFullName: text("repo_full_name").notNull(),
    prNumber: integer("pr_number").notNull(),
    prAuthor: text("pr_author").notNull(),
    /** GitHub's last-changed time, so a late delivery can't undo a newer one. */
    prUpdatedAt: timestamptz("pr_updated_at").notNull(),
    mergedAt: timestamptz("merged_at"),
    /** CI results for `headSha`, one per GitHub app that runs checks. */
    ciSuites: jsonb("ci_suites")
      .$type<Record<string, "success" | "failure" | "pending">>()
      .notNull()
      .default({}),
    prUrl: text("pr_url").notNull(),
    prTitle: text("pr_title").notNull(),
    headSha: text("head_sha").notNull(),
    status: submissionStatus("status").notNull().default("pending_review"),
    reviewedBy: staffRef("reviewed_by"),
    reviewedAt: timestamptz("reviewed_at"),
  },
  (t) => [
    unique("submissions_unique").on(t.assignmentId, t.userId),
    unique("submissions_pr_unique").on(t.repoFullName, t.prNumber),
    index("submissions_status_idx").on(t.status),
  ],
).enableRLS();

export const submissionFeedback = pgTable(
  "submission_feedback",
  {
    ...base(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    authorId: staffRef("author_id"),
    kind: feedbackKind("kind").notNull().default("comment"),
    body: text("body").notNull(),
    githubReviewId: text("github_review_id").unique(),
  },
  (t) => [index("submission_feedback_submission_idx").on(t.submissionId)],
).enableRLS();

export const unmatchedPrs = pgTable(
  "unmatched_prs",
  {
    ...base(),
    repoFullName: text("repo_full_name").notNull(),
    prNumber: integer("pr_number").notNull(),
    payloadSummary: jsonb("payload_summary").$type<Record<string, unknown>>().notNull(),
    resolved: boolean("resolved").notNull().default(false),
  },
  (t) => [unique("unmatched_prs_pr_unique").on(t.repoFullName, t.prNumber)],
).enableRLS();
