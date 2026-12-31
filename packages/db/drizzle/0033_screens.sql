CREATE TYPE "public"."screen_orientation" AS ENUM('landscape', 'portrait');--> statement-breakpoint
CREATE TABLE "screen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token" text NOT NULL,
	"document_id" uuid,
	"orientation" "screen_orientation" DEFAULT 'landscape' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"last_seen_at" timestamp,
	"last_seen_info" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"updated_by_id" text,
	CONSTRAINT "screen_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "screen" ADD CONSTRAINT "screen_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen" ADD CONSTRAINT "screen_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen" ADD CONSTRAINT "screen_updated_by_id_user_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "screen_site_idx" ON "screen" USING btree ("site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "screen_site_default_idx" ON "screen" USING btree ("site_id") WHERE "screen"."is_default";