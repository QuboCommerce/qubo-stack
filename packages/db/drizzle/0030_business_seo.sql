ALTER TABLE "site_settings" ADD COLUMN "price_range" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "social_profiles" jsonb DEFAULT '[]'::jsonb NOT NULL;