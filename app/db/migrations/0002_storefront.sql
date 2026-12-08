-- Storefront customisation: search-engine fields for collections, and a draft copy of the store
-- settings for the studio preview. Additive; nothing is backfilled.
ALTER TABLE "categories" ADD COLUMN "seo_title" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "seo_description" text;--> statement-breakpoint
ALTER TABLE "store_settings" ADD COLUMN "draft" jsonb;