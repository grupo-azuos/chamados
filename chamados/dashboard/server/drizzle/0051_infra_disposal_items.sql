CREATE TABLE "inventory"."disposal_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"type" text NOT NULL,
	"reason" text NOT NULL,
	"computer_id" integer,
	"part_id" integer,
	"ticket_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text NOT NULL,
	"updated_at" timestamp with time zone,
	"updated_by" text,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	CONSTRAINT "disposal_items_type_valid" CHECK ("inventory"."disposal_items"."type" in ('defect', 'scrap')),
	CONSTRAINT "disposal_items_category_valid" CHECK ("inventory"."disposal_items"."category" in ('ssd', 'memory', 'monitor', 'keyboard', 'mouse', 'headset', 'adapter_dp_vga', 'adapter_hdmi_vga', 'desktop', 'other')),
	CONSTRAINT "disposal_items_quantity_positive" CHECK ("inventory"."disposal_items"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" ADD CONSTRAINT "disposal_items_computer_id_computers_id_fk" FOREIGN KEY ("computer_id") REFERENCES "inventory"."computers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" ADD CONSTRAINT "disposal_items_part_id_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "inventory"."parts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."disposal_items" ADD CONSTRAINT "disposal_items_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "tickets"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "disposal_items_created_idx" ON "inventory"."disposal_items" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "disposal_items_ticket_idx" ON "inventory"."disposal_items" USING btree ("ticket_id");--> statement-breakpoint
ALTER TABLE "inventory"."part_movements" ADD COLUMN "disposal_type" text;--> statement-breakpoint
ALTER TABLE "inventory"."part_movements" ADD CONSTRAINT "part_movements_disposal_type_valid" CHECK ("inventory"."part_movements"."disposal_type" is null or "inventory"."part_movements"."disposal_type" in ('defect', 'scrap'));--> statement-breakpoint
ALTER TABLE "inventory"."computers" ADD COLUMN "disposal_ticket_id" integer;--> statement-breakpoint
ALTER TABLE "inventory"."computers" ADD CONSTRAINT "computers_disposal_ticket_id_tickets_id_fk" FOREIGN KEY ("disposal_ticket_id") REFERENCES "tickets"."tickets"("id") ON DELETE set null ON UPDATE no action;
