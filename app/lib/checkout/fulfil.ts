import { eq } from 'drizzle-orm';
import type Stripe from 'stripe';

import { db } from '@/app/db';
import {
  createOrder,
  DuplicatePaymentError,
  findOrderByPaymentIntent,
  snapshotLines,
  UnfulfillableOrderError,
  type OrderLine,
} from '@/app/db/queries/orders';
import { profiles } from '@/app/db/schema';
import { HttpError, unwrap } from '@/app/lib/api';
import { refundInFull, stripe } from '@/app/lib/stripe-server';

import { fromStripeShipping, verifyPaymentIntentForOrder } from './payment';
import { notifyCustomer } from './status';

/**
 * The one path from a payment to an order, used by the browser and the Stripe webhook alike.
 * Stripe (asked server-side) says what was paid and where it ships; the UNIQUE payment-intent
 * column makes it idempotent. If stock ran out between checkout and payment, the payment is
 * refunded (idempotently) and recorded as a refunded order.
 */
export async function fulfilPaymentIntent(paymentIntentId: string, userId: string) {
  const paymentIntent: Stripe.PaymentIntent = await stripe.paymentIntents
    .retrieve(paymentIntentId)
    .catch((error) => {
      if (error?.code === 'resource_missing') throw new HttpError(400, 'Unknown payment');
      throw error;
    });
  const { lines, shippingCents, discount, amountCents } = unwrap(
    verifyPaymentIntentForOrder(paymentIntent, userId)
  );

  const address = fromStripeShipping(paymentIntent.shipping);
  if (!address) throw new HttpError(400, 'This payment has no shipping address');
  const [profile] = await db
    .select({ email: profiles.email })
    .from(profiles)
    .where(eq(profiles.id, userId));
  if (!profile) throw new HttpError(404, 'Account not found');

  const order = {
    userId,
    customerEmail: profile.email,
    customerName: address.fullName,
    totalCents: amountCents,
    shippingCents,
    discount,
    shippingAddress: { ...address, email: profile.email },
    paymentInfo: {
      method: 'card',
      provider: 'stripe',
      payment_intent_id: paymentIntent.id,
      amount_cents: amountCents,
      currency: paymentIntent.currency,
    },
    stripePaymentIntentId: paymentIntent.id,
    items: [] as OrderLine[],
  };

  try {
    order.items = await snapshotLines(lines);
    const created = await createOrder(order);
    notifyCustomer(created.id, 'confirmed');
    return created;
  } catch (error) {
    if (error instanceof DuplicatePaymentError) {
      const existing = await findOrderByPaymentIntent(paymentIntent.id);
      throw new HttpError(409, error.message, { code: 'ORDER_EXISTS', order: existing });
    }
    if (!(error instanceof UnfulfillableOrderError)) throw error;

    const refund = await refundInFull(
      paymentIntent.id,
      `unfulfillable-${paymentIntent.id}`,
      'out_of_stock'
    );
    // A line that could not be resolved (its variant is gone) cannot be recorded; the refund stands.
    if (order.items.length === 0) {
      console.error(`Refunded ${paymentIntent.id}; order not recorded (variant removed)`);
    } else {
      await createOrder({
        ...order,
        status: 'refunded',
        decrementStock: false,
        paymentInfo: { ...order.paymentInfo, refund_id: refund?.id, refund_reason: 'out_of_stock' },
      })
        .then((refunded) => notifyCustomer(refunded.id, 'refunded'))
        .catch((recordError) => {
          if (recordError instanceof DuplicatePaymentError) return;
          if (recordError instanceof UnfulfillableOrderError) {
            console.error(`Refunded ${paymentIntent.id}; order not recorded (variant removed)`);
            return;
          }
          throw recordError;
        });
    }
    throw new HttpError(
      409,
      'A product in your order sold out just before your payment completed. You have been refunded in full.',
      { code: 'REFUNDED_OUT_OF_STOCK' }
    );
  }
}
