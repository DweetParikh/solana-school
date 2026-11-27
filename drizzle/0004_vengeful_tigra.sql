CREATE TYPE "public"."feedback_kind" AS ENUM('approved', 'changes_requested', 'comment');--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "due_timezone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "submission_feedback" ADD COLUMN "kind" "feedback_kind" DEFAULT 'comment' NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "repo_full_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "pr_author" text NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "pr_updated_at" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "merged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "ci_suites" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "unmatched_prs" ADD COLUMN "repo_full_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "unmatched_prs" ADD COLUMN "pr_number" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "webhook_events" ADD COLUMN "outcome" text;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_pr_unique" UNIQUE("repo_full_name","pr_number");--> statement-breakpoint
ALTER TABLE "unmatched_prs" ADD CONSTRAINT "unmatched_prs_pr_unique" UNIQUE("repo_full_name","pr_number");