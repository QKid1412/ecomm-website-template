import { and, desc, eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, orderItems, orders, profiles, reviews } from '@/app/db/schema';

/** Star reviews. Only customers whose order with the product was delivered may write one. */

export const MAX_REVIEW_LENGTH = 2000;

export async function getReviews(productId: string) {
  const rows = await db
    .select({
      id: reviews.id,
      userId: reviews.userId,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      fullName: profiles.fullName,
    })
    .from(reviews)
    .leftJoin(profiles, eq(profiles.id, reviews.userId))
    .where(eq(reviews.productId, productId))
    .orderBy(desc(reviews.createdAt));
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    rating: row.rating,
    comment: row.comment ?? '',
    created_at: row.createdAt.toISOString(),
    // First name only: reviews are public.
    author: row.fullName?.trim().split(/\s+/)[0] || 'A customer',
  }));
}

export async function getRatingSummary(productId: string) {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      average: sql<string | null>`round(avg(${reviews.rating}), 1)`,
    })
    .from(reviews)
    .where(eq(reviews.productId, productId));
  return { count: row.count, average: row.average === null ? null : Number(row.average) };
}

export async function hasDeliveredPurchase(userId: string, productId: string) {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.userId, userId),
        eq(orders.status, 'delivered'),
        eq(orderItems.productId, productId)
      )
    )
    .limit(1);
  return Boolean(row);
}

/** One review per customer and product; writing again replaces it. */
export async function saveReview(
  userId: string,
  productId: string,
  rating: number,
  comment: string
) {
  await db
    .insert(reviews)
    .values({ userId, productId, rating, comment })
    .onConflictDoUpdate({
      target: [reviews.userId, reviews.productId],
      set: { rating, comment, updatedAt: new Date() },
    });
}

/** A studio moderator removes someone's review; recorded in the activity log in the same statement. */
export async function deleteReviewAsAdmin(actor: { id: string; email: string | null }, id: string) {
  const { rows } = await db.execute(sql`
    with deleted as (
      delete from ${reviews} where id = ${id} returning id, product_id, rating
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, 'review.delete', 'review', deleted.id,
        jsonb_build_object('product_id', deleted.product_id, 'rating', deleted.rating)
      from deleted
      returning id
    )
    select id from deleted`);
  return rows.length > 0;
}

export async function deleteReview(where: { id: string } | { userId: string; productId: string }) {
  const condition =
    'id' in where
      ? eq(reviews.id, where.id)
      : and(eq(reviews.userId, where.userId), eq(reviews.productId, where.productId));
  const deleted = await db.delete(reviews).where(condition).returning({ id: reviews.id });
  return deleted.length > 0;
}
