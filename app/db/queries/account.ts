import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import {
  cartItems,
  contactMessages,
  products,
  productVariants,
  profiles,
  stockAlerts,
  wishlist,
} from '@/app/db/schema';

import { getProductsByIds } from './catalogue';

/** User-scoped data. `userId` must come from the verified session, never from the request. */

export const PROFILE_FIELDS = [
  'full_name',
  'phone',
  'address',
  'city',
  'state',
  'postal_code',
  'country',
] as const;
type ProfileUpdate = Partial<Record<(typeof PROFILE_FIELDS)[number], string>>;

const toProfile = (row: typeof profiles.$inferSelect) => ({
  full_name: row.fullName ?? '',
  email: row.email,
  phone: row.phone ?? '',
  address: row.address ?? '',
  city: row.city ?? '',
  state: row.state ?? '',
  postal_code: row.postalCode ?? '',
  country: row.country ?? 'US',
  email_verified: row.emailVerifiedAt !== null,
});

/** Reads the profile, creating it on first use; `defaults` apply only on creation. */
export async function ensureProfile(
  userId: string,
  email: string | null,
  defaults: { fullName?: string | null; avatarUrl?: string | null; emailVerifiedAt?: Date } = {}
) {
  const find = () => db.select().from(profiles).where(eq(profiles.id, userId));
  let [row] = await find();
  if (!row) {
    await db
      .insert(profiles)
      .values({ id: userId, email: email ?? `${userId}@unknown.local`, ...defaults })
      .onConflictDoNothing();
    [row] = await find();
  }
  if (!row) throw new Error('Profile could not be created');
  return toProfile(row);
}

export async function updateProfile(userId: string, update: ProfileUpdate) {
  const [row] = await db
    .update(profiles)
    .set({
      fullName: update.full_name,
      phone: update.phone,
      address: update.address,
      city: update.city,
      state: update.state,
      postalCode: update.postal_code,
      country: update.country,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, userId))
    .returning();
  return toProfile(row);
}

/** Joins rows to their products, dropping rows whose product no longer exists. */
async function withProducts<T extends { productId: string | null }>(rows: T[]) {
  const byId = new Map(
    (await getProductsByIds(rows.flatMap((row) => (row.productId ? [row.productId] : [])))).map(
      (p) => [p.id, p]
    )
  );
  return rows.flatMap((row) => {
    const product = row.productId ? byId.get(row.productId) : undefined;
    return product ? [{ row, product }] : [];
  });
}

export async function getWishlist(userId: string) {
  const rows = await db.select().from(wishlist).where(eq(wishlist.userId, userId));
  return (await withProducts(rows)).map(({ row, product }) => ({
    id: row.id,
    product_id: product.id,
    product,
  }));
}

export async function addToWishlist(userId: string, productId: string) {
  await db.insert(wishlist).values({ userId, productId }).onConflictDoNothing();
}

export async function removeFromWishlist(userId: string, productId: string) {
  await db
    .delete(wishlist)
    .where(and(eq(wishlist.userId, userId), eq(wishlist.productId, productId)));
}

/** The saved bag: lines whose variant can still be bought; anything retired since drops out. */
export async function getCart(userId: string) {
  const rows = await db.select().from(cartItems).where(eq(cartItems.userId, userId));
  return (await withProducts(rows)).flatMap(({ row, product }) => {
    const variant =
      product.status === 'active' && product.variants.find((v) => v.id === row.variantId);
    return variant ? [{ product, variant, quantity: row.quantity }] : [];
  });
}

/** Adds to the existing line, or creates it. */
export async function addCartItem(
  userId: string,
  line: { productId: string; variantId: string },
  quantity = 1
) {
  await db
    .insert(cartItems)
    .values({ userId, ...line, quantity })
    .onConflictDoUpdate({
      target: [cartItems.userId, cartItems.variantId],
      // Capped like a checkout line (the CHECK allows 1–99).
      set: {
        quantity: sql`least(cart_items.quantity + excluded.quantity, 99)`,
        updatedAt: new Date(),
      },
    });
}

/** Sets an absolute quantity; zero or less removes the line. */
export async function setCartItemQuantity(
  userId: string,
  line: { productId: string; variantId: string },
  quantity: number
) {
  if (quantity <= 0) return removeCartItem(userId, line.variantId);
  await db
    .insert(cartItems)
    .values({ userId, ...line, quantity })
    .onConflictDoUpdate({
      target: [cartItems.userId, cartItems.variantId],
      set: { quantity, updatedAt: new Date() },
    });
}

/** Signing in: the guest bag joins the saved one, keeping the larger quantity of each variant. */
export async function mergeCartItems(
  userId: string,
  lines: { productId: string; variantId: string; quantity: number }[]
) {
  if (lines.length === 0) return;
  await db
    .insert(cartItems)
    .values(lines.map((line) => ({ userId, ...line })))
    .onConflictDoUpdate({
      target: [cartItems.userId, cartItems.variantId],
      set: {
        quantity: sql`greatest(cart_items.quantity, excluded.quantity)`,
        updatedAt: new Date(),
      },
    });
}

export async function removeCartItem(userId: string, variantId: string) {
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.variantId, variantId)));
}

export async function clearCart(userId: string) {
  await db.delete(cartItems).where(eq(cartItems.userId, userId));
}

export async function createContactMessage(values: typeof contactMessages.$inferInsert) {
  await db.insert(contactMessages).values(values);
}

export async function hasStockAlert(userId: string, variantId: string) {
  const [row] = await db
    .select({ userId: stockAlerts.userId })
    .from(stockAlerts)
    .where(and(eq(stockAlerts.userId, userId), eq(stockAlerts.variantId, variantId)));
  return Boolean(row);
}

export async function setStockAlert(
  userId: string,
  line: { productId: string; variantId: string },
  on: boolean
) {
  if (on)
    await db
      .insert(stockAlerts)
      .values({ userId, ...line })
      .onConflictDoNothing();
  else
    await db
      .delete(stockAlerts)
      .where(and(eq(stockAlerts.userId, userId), eq(stockAlerts.variantId, line.variantId)));
}

/**
 * If the variant is back in stock and its product is on sale, removes and returns everyone waiting
 * for it — in one statement, so each person is told once even if two restocks race.
 */
export async function takeStockAlerts(variantId: string) {
  const { rows } = await db.execute<{ email: string; name: string; slug: string }>(sql`
    with available as (
      select v.id, p.name, p.slug from ${productVariants} v join ${products} p on p.id = v.product_id
      where v.id = ${variantId} and v.stock > 0 and v.is_active and p.status = 'active'
    ),
    taken as (
      delete from ${stockAlerts}
      where variant_id in (select id from available)
      returning user_id
    )
    select pr.email, a.name, a.slug
    from taken join ${profiles} pr on pr.id = taken.user_id cross join available a`);
  return rows;
}
