import { and, eq, lte, ne, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { discountRedemptions, discounts } from '@/app/db/schema';
import { stripe } from '@/app/lib/stripe-server';

/**
 * Discount usage limits, made strict. A checkout that applies a code reserves one use of it when
 * its PaymentIntent is created; the order turns the reservation into a redemption, and a
 * reservation that is not paid for is released once its PaymentIntent has been cancelled (so a
 * released reservation can never be paid). The limit counts redemptions plus reservations, and
 * reserving locks the code's row first, so concurrent checkouts cannot both take the last use.
 */

/** How long a checkout holds a use of a limited code before it can be given to someone else. */
export const HOLD_MINUTES = 30;

/** True when the PaymentIntent can no longer be paid (cancelled now, or already). */
async function cancelUnpaid(paymentIntentId: string): Promise<boolean> {
  try {
    await stripe.paymentIntents.cancel(paymentIntentId);
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === 'resource_missing') return true;
    // Already succeeded or processing: the payment stands and its order will redeem the code.
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId).catch(() => null);
    return paymentIntent?.status === 'canceled';
  }
}

/** A statement: gives a reservation back (no-op once redeemed or released). */
export const releaseReservation = (paymentIntentId: string) =>
  db
    .update(discountRedemptions)
    .set({ status: 'released', updatedAt: new Date() })
    .where(
      and(
        eq(discountRedemptions.paymentIntentId, paymentIntentId),
        eq(discountRedemptions.status, 'reserved')
      )
    );

/** Releases each hold whose payment could be cancelled; returns how many were released. */
async function releaseHolds(rows: { paymentIntentId: string }[]) {
  let released = 0;
  for (const { paymentIntentId } of rows) {
    if (await cancelUnpaid(paymentIntentId)) {
      await releaseReservation(paymentIntentId);
      released += 1;
    }
  }
  return released;
}

/** One attempt, in one transaction: lock the code, then reserve if a use is still free. */
async function tryReserve(discountId: string, paymentIntentId: string, userId: string) {
  const [, inserted] = await db.batch([
    db.execute(sql`select id from ${discounts} where id = ${discountId}::uuid for update`),
    // A new statement, so it sees every reservation committed before the lock was granted.
    db.execute(sql`
      insert into ${discountRedemptions} (discount_id, payment_intent_id, user_id, status, expires_at)
      select d.id, ${paymentIntentId}, ${userId}::uuid, 'reserved',
        now() + make_interval(mins => ${HOLD_MINUTES})
      from ${discounts} d
      where d.id = ${discountId}::uuid
        and d.is_active
        and (d.starts_at is null or d.starts_at <= now())
        and (d.ends_at is null or d.ends_at > now())
        and (
          d.max_redemptions is null
          or d.redemptions + (
            select count(*) from ${discountRedemptions} r
            where r.discount_id = d.id and r.status = 'reserved'
          ) < d.max_redemptions
        )
      returning id`),
  ]);
  return inserted.rows.length === 1;
}

/**
 * Reserves one use of the code for this PaymentIntent; false when none is left (the caller
 * cancels the PaymentIntent). The customer's own earlier hold on the code (a checkout they went
 * back from) gives way first; when the code looks used up, holds past HOLD_MINUTES are released
 * (their payments cancelled) and the reservation is tried once more.
 */
export async function reserveDiscount(
  discountId: string,
  paymentIntentId: string,
  userId: string
): Promise<boolean> {
  const held = (where: ReturnType<typeof and>) =>
    db
      .select({ paymentIntentId: discountRedemptions.paymentIntentId })
      .from(discountRedemptions)
      .where(where)
      .limit(20);

  await releaseHolds(
    await held(
      and(
        eq(discountRedemptions.discountId, discountId),
        eq(discountRedemptions.userId, userId),
        eq(discountRedemptions.status, 'reserved'),
        ne(discountRedemptions.paymentIntentId, paymentIntentId)
      )
    )
  );
  if (await tryReserve(discountId, paymentIntentId, userId)) return true;

  const expired = await held(
    and(
      eq(discountRedemptions.discountId, discountId),
      eq(discountRedemptions.status, 'reserved'),
      lte(discountRedemptions.expiresAt, sql`now()`)
    )
  );
  if (expired.length > 0 && (await releaseHolds(expired)) > 0) {
    return tryReserve(discountId, paymentIntentId, userId);
  }
  return false;
}

/**
 * Statements for the order's batch: the reservation becomes a redemption (or one is recorded, for
 * a payment started before reservations existed) and the code's count goes up by one.
 */
export const redeemStatements = (discountId: string, paymentIntentId: string, userId: string) =>
  [
    db
      .insert(discountRedemptions)
      .values({
        discountId,
        paymentIntentId,
        userId,
        status: 'redeemed',
        expiresAt: new Date(),
      })
      .onConflictDoUpdate({
        target: discountRedemptions.paymentIntentId,
        set: { status: 'redeemed', updatedAt: new Date() },
      }),
    db
      .update(discounts)
      .set({ redemptions: sql`${discounts.redemptions} + 1` })
      .where(eq(discounts.id, discountId)),
  ] as const;
