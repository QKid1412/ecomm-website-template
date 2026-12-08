-- Order fulfilment: shipment and refund columns, status and quantity CHECKs, image alt text, and
-- newsletter sign-ups told apart from contact messages. Additive; existing rows are backfilled
-- below so the new CHECKs hold. orders_status_valid fails if a store wrote statuses of its own:
-- check first with  select status, count(*) from orders group by 1;
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'processing';--> statement-breakpoint
ALTER TABLE "contact_messages" ADD COLUMN "kind" text DEFAULT 'contact' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "carrier" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "tracking_number" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "refunded_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_images" ADD COLUMN "alt_text" text;--> statement-breakpoint
UPDATE "cart_items" SET "quantity" = least(greatest("quantity", 1), 99) WHERE "quantity" NOT BETWEEN 1 AND 99;--> statement-breakpoint
UPDATE "contact_messages" SET "kind" = 'newsletter' WHERE "name" = 'Newsletter signup';--> statement-breakpoint
UPDATE "orders" SET "refunded_cents" = round("total" * 100)::int WHERE "payment_info"->>'refund_id' IS NOT NULL;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_valid" CHECK ("cart_items"."quantity" between 1 and 99);--> statement-breakpoint
ALTER TABLE "contact_messages" ADD CONSTRAINT "contact_messages_kind_valid" CHECK ("contact_messages"."kind" in ('contact', 'newsletter'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_status_valid" CHECK ("orders"."status" in ('processing', 'shipped', 'delivered', 'cancelled', 'refunded'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_cents_non_negative" CHECK ("orders"."refunded_cents" >= 0);