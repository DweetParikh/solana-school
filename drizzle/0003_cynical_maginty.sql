ALTER TABLE "users" ADD COLUMN "calendar_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD COLUMN "timezone" text DEFAULT 'UTC' NOT NULL;