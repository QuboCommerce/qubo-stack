ALTER TABLE "post_category" ADD CONSTRAINT "post_category_post_id_blog_category_id_pk" PRIMARY KEY("post_id","blog_category_id");--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "locale" text;--> statement-breakpoint
UPDATE "post" SET "locale" = "site"."locale" FROM "site" WHERE "site"."id" = "post"."site_id";--> statement-breakpoint
ALTER TABLE "post" ALTER COLUMN "locale" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "body_html" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "cover_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "gallery" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "reading_minutes" integer;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "meta_title" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "meta_description" text;--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "updated_by_id" text;--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_cover_asset_id_asset_id_fk" FOREIGN KEY ("cover_asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post" ADD CONSTRAINT "post_updated_by_id_user_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_category_site_slug_idx" ON "blog_category" USING btree ("site_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "post_site_locale_slug_idx" ON "post" USING btree ("site_id","locale","slug");