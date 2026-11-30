CREATE TABLE "software"."software_project_statuses" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "software"."software_projects" DROP CONSTRAINT "software_projects_status_valid";--> statement-breakpoint
ALTER TABLE "software"."software_projects" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
CREATE UNIQUE INDEX "software_project_statuses_name_idx" ON "software"."software_project_statuses" USING btree (lower("name"));