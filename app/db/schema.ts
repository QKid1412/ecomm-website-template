import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** Source of truth for the database. Change it, then `npm run db:generate && npm run db:migrate`. */

const now = sql`timezone('utc'::text, now())`;
const tz = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => tz('created_at').notNull().default(now);
const updatedAt = () => tz('updated_at').notNull().default(now);
const money = (name: string) => numeric(name, { precision: 10, scale: 2 }).notNull();
const userId = () => uuid('user_id').references(() => profiles.id, { onDelete: 'cascade' });
const productId = () => uuid('product_id').references(() => products.id, { onDelete: 'cascade' });

/* Accounts ------------------------------------------------------------------ */

/** `id` is the Auth.js session subject for every sign-in method. */
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  fullName: text('full_name'),
  avatarUrl: text('avatar_url'),
  phone: text('phone'),
  address: text('address'),
  city: text('city'),
  state: text('state'),
  postalCode: text('postal_code'),
  country: text('country').default('US'),
  emailVerifiedAt: tz('email_verified_at'),
  /** Sessions signed in before this are refused (sign out everywhere, password reset). */
  sessionsValidAfter: tz('sessions_valid_after'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Separate from profiles so a password hash can never be returned with a profile. */
export const userCredentials = pgTable('user_credentials', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** OAuth (Google) account → profile links. */
export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: id(),
    userId: userId().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => ({
    providerAccount: unique('auth_accounts_provider_provider_account_id_key').on(
      t.provider,
      t.providerAccountId
    ),
    user: index('idx_auth_accounts_user_id').on(t.userId),
  })
);

export const roles = pgTable('roles', {
  id: id(),
  name: text('name').notNull().unique(),
  description: text('description'),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: id(),
    userId: userId().notNull(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({
    userRole: unique('user_roles_user_id_role_id_key').on(t.userId, t.roleId),
    user: index('idx_user_roles_user_id').on(t.userId),
    role: index('idx_user_roles_role_id').on(t.roleId),
  })
);

/* Catalogue ----------------------------------------------------------------- */

export const categories = pgTable('categories', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  image: text('image'),
  /** Search-engine title and description; empty uses the name and description. */
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  /** Storefront order: ascending, then name. */
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const tags = pgTable('tags', {
  id: id(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * What a product is: name, story, category, images, URL, status and the names of up to two options
 * (e.g. "Length", "Colour"). What is bought — price, stock, SKU — lives on product_variants.
 */
export const products = pgTable(
  'products',
  {
    id: id(),
    name: text('name').notNull(),
    /** Canonical URL segment; editable only while the product is a draft. */
    slug: text('slug').notNull().unique('products_slug_key'),
    /** draft: hidden · active: on sale · archived: visible at its URL, not for sale. */
    status: text('status').notNull().default('active'),
    description: text('description'),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    option1Name: text('option1_name'),
    option2Name: text('option2_name'),
    /** Primary image, kept in sync with product_images in the same transaction. */
    imageUrl: text('imageurl').notNull(), // lowercase: the original DDL left it unquoted
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'restrict' }),
    isFeatured: boolean('is_featured').default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    status: check('products_status_valid', sql`${t.status} in ('draft', 'active', 'archived')`),
    options: check(
      'products_option_order',
      sql`${t.option2Name} is null or ${t.option1Name} is not null`
    ),
  })
);

/**
 * The purchasable unit. A product without options has exactly one variant whose option values are
 * null. Orders decrement stock here in the same transaction; the CHECK makes overselling impossible.
 */
export const productVariants = pgTable(
  'product_variants',
  {
    id: id(),
    productId: productId().notNull(),
    option1Value: text('option1_value'),
    option2Value: text('option2_value'),
    sku: text('sku').unique('product_variants_sku_key'),
    price: money('price'),
    stock: integer('stock').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    product: index('idx_product_variants_product_id').on(t.productId),
    // NULLS NOT DISTINCT: a product cannot have two default (option-less) variants.
    options: unique('product_variants_product_options_key')
      .on(t.productId, t.option1Value, t.option2Value)
      .nullsNotDistinct(),
    stockNonNegative: check('product_variants_stock_non_negative', sql`${t.stock} >= 0`),
    priceNonNegative: check('product_variants_price_non_negative', sql`${t.price} >= 0`),
  })
);

export const productImages = pgTable(
  'product_images',
  {
    id: id(),
    productId: productId(),
    imageUrl: text('image_url').notNull(),
    /** Describes the picture for screen readers; the product name is used when empty. */
    altText: text('alt_text'),
    isPrimary: boolean('is_primary').default(false),
    displayOrder: integer('display_order').notNull(),
  },
  (t) => ({
    product: index('idx_product_images_product_id').on(t.productId),
    onePrimary: uniqueIndex('unique_primary_image_per_product')
      .on(t.productId)
      .where(sql`${t.isPrimary}`),
  })
);

export const productTags = pgTable(
  'product_tags',
  {
    productId: productId(),
    tagId: uuid('tag_id').references(() => tags.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.productId, t.tagId] }) })
);

/* Commerce ------------------------------------------------------------------ */

/**
 * An order is a self-contained record: customer, address, lines and amounts are snapshots taken at
 * purchase, so it survives edits to products and the deletion of the customer's account.
 */
export const orders = pgTable(
  'orders',
  {
    id: id(),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    customerEmail: text('customer_email').notNull(),
    customerName: text('customer_name').notNull().default(''),
    status: text('status').notNull().default('processing'),
    total: money('total'), // what was charged: subtotal - discount + shipping
    shippingTotal: numeric('shipping_total', { precision: 10, scale: 2 }).notNull().default('0'),
    /** The discount code as entered and the amount it took off, frozen at purchase. */
    discountCode: text('discount_code'),
    discountTotal: numeric('discount_total', { precision: 10, scale: 2 }).notNull().default('0'),
    shippingAddress: jsonb('shipping_address').notNull(),
    paymentInfo: jsonb('payment_info').notNull(),
    /** UNIQUE: one payment can never become two orders. */
    stripePaymentIntentId: text('stripe_payment_intent_id').unique(
      'orders_stripe_payment_intent_id_key'
    ),
    /** Shipment, as the studio recorded it; corrected tracking replaces it. */
    carrier: text('carrier'),
    trackingNumber: text('tracking_number'),
    shippedAt: tz('shipped_at'),
    deliveredAt: tz('delivered_at'),
    /** Refunded so far, from Stripe (full or partial); 0 when nothing was refunded. */
    refundedCents: integer('refunded_cents').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    user: index('idx_orders_user_id').on(t.userId),
    status: check(
      'orders_status_valid',
      sql`${t.status} in ('processing', 'shipped', 'delivered', 'cancelled', 'refunded')`
    ),
    refunded: check('orders_refunded_cents_non_negative', sql`${t.refundedCents} >= 0`),
  })
);

export const orderItems = pgTable(
  'order_items',
  {
    id: id(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'restrict' }),
    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'restrict' }),
    /** Snapshots at purchase: never read from the live product. */
    productName: text('product_name').notNull(),
    variantOptions: jsonb('variant_options')
      .$type<{ name: string; value: string }[]>()
      .notNull()
      .default([]),
    sku: text('sku'),
    quantity: integer('quantity').notNull(),
    priceAtTime: money('price_at_time'),
    createdAt: createdAt(),
  },
  (t) => ({
    order: index('idx_order_items_order_id').on(t.orderId),
    product: index('idx_order_items_product_id').on(t.productId),
    variant: index('idx_order_items_variant_id').on(t.variantId),
  })
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: id(),
    userId: userId().notNull(),
    productId: productId().notNull(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    userVariant: unique('cart_items_user_id_variant_id_key').on(t.userId, t.variantId),
    // The same bounds as a checkout line (MAX_QUANTITY_PER_LINE).
    quantity: check('cart_items_quantity_valid', sql`${t.quantity} between 1 and 99`),
  })
);

export const wishlist = pgTable(
  'wishlist',
  {
    id: id(),
    userId: userId(),
    productId: productId(),
    createdAt: createdAt(),
  },
  (t) => ({ userProduct: unique('wishlist_user_id_product_id_key').on(t.userId, t.productId) })
);

/* Promotions ---------------------------------------------------------------- */

/**
 * Discount codes. Checked and applied on the server only: the browser sends a code, never an
 * amount. `redemptions` counts paid orders that used the code (less those cancelled or refunded);
 * `max_redemptions` limits it together with the checkouts holding the code right now (below).
 */
export const discounts = pgTable(
  'discounts',
  {
    id: id(),
    /** Stored upper-case; matched case-insensitively. */
    code: text('code').notNull().unique('discounts_code_key'),
    /** percent: `value` is 1–100 · fixed: `value` is an amount in cents. */
    kind: text('kind').notNull(),
    value: integer('value').notNull(),
    minSubtotalCents: integer('min_subtotal_cents').notNull().default(0),
    startsAt: tz('starts_at'),
    endsAt: tz('ends_at'),
    maxRedemptions: integer('max_redemptions'),
    redemptions: integer('redemptions').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    kind: check('discounts_kind_valid', sql`${t.kind} in ('percent', 'fixed')`),
    value: check(
      'discounts_value_valid',
      sql`${t.value} > 0 and (${t.kind} <> 'percent' or ${t.value} <= 100)`
    ),
  })
);

/**
 * One row per payment that applied a code. `reserved` holds one use of the code while the
 * customer pays (created with the PaymentIntent, at most one per customer and code); it becomes
 * `redeemed` with the order, or `released` once its PaymentIntent is cancelled, its order
 * cancelled or refunded, or the payment could not be recorded. A code's limit counts
 * `redemptions` plus `reserved` rows, under a lock on the code, so it is never exceeded.
 */
export const discountRedemptions = pgTable(
  'discount_redemptions',
  {
    id: id(),
    discountId: uuid('discount_id')
      .notNull()
      .references(() => discounts.id, { onDelete: 'cascade' }),
    paymentIntentId: text('payment_intent_id')
      .notNull()
      .unique('discount_redemptions_payment_intent_id_key'),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('reserved'),
    /** A reservation past this time is released once its PaymentIntent is cancelled. */
    expiresAt: tz('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    status: check(
      'discount_redemptions_status_valid',
      sql`${t.status} in ('reserved', 'redeemed', 'released')`
    ),
    discount: index('idx_discount_redemptions_discount_status').on(t.discountId, t.status),
    user: index('idx_discount_redemptions_user_id').on(t.userId),
  })
);

/* Store --------------------------------------------------------------------- */

/**
 * The store's own settings (name, texts, theme, shipping) as one validated document, edited in
 * the studio. A single row: the CHECK keeps it that way.
 */
export const storeSettings = pgTable(
  'store_settings',
  {
    id: integer('id').primaryKey().default(1),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull(),
    /** Unsaved changes being previewed in the studio; only an administrator's preview reads it. */
    draft: jsonb('draft').$type<Record<string, unknown>>(),
    updatedAt: updatedAt(),
  },
  (t) => ({ single: check('store_settings_single_row', sql`${t.id} = 1`) })
);

/* Engagement ---------------------------------------------------------------- */

/** Star ratings from verified buyers; kept, unattributed, when the author's account is deleted. */
export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    productId: productId().notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ userProduct: unique('reviews_user_id_product_id_key').on(t.userId, t.productId) })
);

/** "Email me when it's back": one row per waiting customer, deleted when the email goes out. */
export const stockAlerts = pgTable(
  'stock_alerts',
  {
    userId: userId().notNull(),
    productId: productId().notNull(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.userId, t.variantId] }) })
);

export const contactMessages = pgTable(
  'contact_messages',
  {
    id: id(),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    /** contact: the contact form · newsletter: a newsletter sign-up. */
    kind: text('kind').notNull().default('contact'),
    name: text('name').notNull(),
    email: text('email').notNull(),
    message: text('message').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    kind: check('contact_messages_kind_valid', sql`${t.kind} in ('contact', 'newsletter')`),
  })
);

/* Security ------------------------------------------------------------------ */

/** Rate-limit windows (app/lib/rate-limit.ts); keys are hashes. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: tz('window_start').notNull(),
  count: integer('count').notNull(),
});

/** Single-use email tokens (password reset, email verification); only a SHA-256 hash is stored. */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: id(),
    userId: userId().notNull(),
    purpose: text('purpose').notNull(),
    tokenHash: text('token_hash').notNull().unique('auth_tokens_token_hash_key'),
    expiresAt: tz('expires_at').notNull(),
    usedAt: tz('used_at'),
    createdAt: createdAt(),
  },
  (t) => ({ user: index('idx_auth_tokens_user_id').on(t.userId) })
);

/**
 * Administrative changes, written in the same transaction as the change itself. `changes` holds
 * before/after values of the fields touched — never secrets or customer contact details.
 */
export const adminEvents = pgTable(
  'admin_events',
  {
    id: id(),
    actorId: uuid('actor_id').references(() => profiles.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    changes: jsonb('changes').$type<Record<string, unknown>>().notNull().default({}),
    reason: text('reason'),
    createdAt: createdAt(),
  },
  (t) => ({
    entity: index('idx_admin_events_entity').on(t.entityType, t.entityId, t.createdAt),
    created: index('idx_admin_events_created_at').on(t.createdAt),
  })
);

/** Session ids revoked by sign-out, kept until the token would have expired. */
export const revokedSessions = pgTable('revoked_sessions', {
  sessionId: text('session_id').primaryKey(),
  expiresAt: tz('expires_at').notNull(),
});
