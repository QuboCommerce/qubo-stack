CREATE TYPE "public"."composer_level" AS ENUM('suggest', 'apply');--> statement-breakpoint
CREATE TYPE "public"."composer_role" AS ENUM('user', 'qubit');--> statement-breakpoint
CREATE TYPE "public"."composer_status" AS ENUM('held', 'queued', 'running', 'done', 'proposed', 'stopped', 'failed');--> statement-breakpoint
CREATE TABLE "composer_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"role" "composer_role" NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"status" "composer_status" DEFAULT 'done' NOT NULL,
	"level" "composer_level" DEFAULT 'apply' NOT NULL,
	"node_id" text,
	"tool_calls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"revision_id" uuid,
	"base_revision_id" uuid,
	"undone_at" timestamp,
	"reason" text,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"created_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "composer_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"wanted" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "composer_thread" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"title" text NOT NULL,
	"created_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "composer_message" ADD CONSTRAINT "composer_message_thread_id_composer_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."composer_thread"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_message" ADD CONSTRAINT "composer_message_revision_id_document_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."document_revision"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_message" ADD CONSTRAINT "composer_message_base_revision_id_document_revision_id_fk" FOREIGN KEY ("base_revision_id") REFERENCES "public"."document_revision"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_message" ADD CONSTRAINT "composer_message_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_request" ADD CONSTRAINT "composer_request_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_thread" ADD CONSTRAINT "composer_thread_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_thread" ADD CONSTRAINT "composer_thread_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "composer_thread" ADD CONSTRAINT "composer_thread_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "composer_message_thread_idx" ON "composer_message" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "composer_request_site_idx" ON "composer_request" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "composer_thread_document_idx" ON "composer_thread" USING btree ("document_id","updated_at");--> statement-breakpoint
CREATE INDEX "composer_thread_site_idx" ON "composer_thread" USING btree ("site_id","updated_at");