CREATE TABLE "inventory"."disposal_reasons" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "disposal_reasons_name_idx" ON "inventory"."disposal_reasons" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "inventory"."computers" DROP CONSTRAINT IF EXISTS "computers_disposal_type_valid";--> statement-breakpoint
ALTER TABLE "inventory"."computers" DROP CONSTRAINT IF EXISTS "computers_disposal_complete";--> statement-breakpoint
ALTER TABLE "inventory"."computers" ADD CONSTRAINT "computers_disposal_complete" CHECK ((("disposed_at" IS NULL AND "disposal_type" IS NULL AND "disposal_reason" IS NULL) OR ("disposed_at" IS NOT NULL AND "disposal_type" IS NOT NULL)));--> statement-breakpoint
ALTER TABLE "inventory"."part_movements" DROP CONSTRAINT IF EXISTS "part_movements_disposal_type_valid";--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" DROP CONSTRAINT IF EXISTS "disposal_items_type_valid";--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" ALTER COLUMN "reason" DROP NOT NULL;
