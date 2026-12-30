CREATE TABLE "knowledge_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"locale" text,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_ref" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "assistant" jsonb;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "assistant" jsonb;--> statement-breakpoint
ALTER TABLE "knowledge_entry" ADD CONSTRAINT "knowledge_entry_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_entry_site_idx" ON "knowledge_entry" USING btree ("site_id","enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_entry_ref_idx" ON "knowledge_entry" USING btree ("site_id","source_ref","locale");