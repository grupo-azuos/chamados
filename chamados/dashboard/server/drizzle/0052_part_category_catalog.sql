CREATE TABLE "inventory"."part_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "part_categories_name_idx" ON "inventory"."part_categories" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "inventory"."parts" DROP CONSTRAINT IF EXISTS "parts_category_valid";--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" DROP CONSTRAINT IF EXISTS "disposal_items_category_valid";
