CREATE TABLE "software"."software_project_deliverables" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"due_date" date,
	"owner_id" text,
	"owner_name" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL,
	"updated_at" timestamp with time zone,
	"updated_by" text,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	CONSTRAINT "software_project_deliverables_status_valid" CHECK ("software"."software_project_deliverables"."status" in ('planned', 'in_progress', 'review', 'blocked', 'done')),
	CONSTRAINT "software_project_deliverables_title_not_blank" CHECK (length(btrim("software"."software_project_deliverables"."title")) > 0)
);
--> statement-breakpoint
ALTER TABLE "software"."software_projects" ADD COLUMN "target_date" date;--> statement-breakpoint
ALTER TABLE "software"."software_projects" ADD COLUMN "current_focus" text;--> statement-breakpoint
ALTER TABLE "software"."software_project_deliverables" ADD CONSTRAINT "software_project_deliverables_project_id_software_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "software"."software_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "software_project_deliverables_project_idx" ON "software"."software_project_deliverables" USING btree ("project_id","position");--> statement-breakpoint
CREATE INDEX "software_project_deliverables_due_idx" ON "software"."software_project_deliverables" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX "software_project_deliverables_owner_idx" ON "software"."software_project_deliverables" USING btree ("owner_id");
