import Stripe from 'stripe';

// Server-only. The account is pinned to 2023-10-16; the SDK types only know their own default.
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2023-10-16' as Stripe.LatestApiVersion,
});

/** Refunds a payment in full, once: the idempotency key and an already-refunded charge both no-op. */
export async function refundInFull(paymentIntent: string, idempotencyKey: string, reason: string) {
  try {
    return await stripe.refunds.create(
      { payment_intent: paymentIntent, metadata: { reason } },
      { idempotencyKey }
    );
  } catch (error) {
    if ((error as { code?: string }).code === 'charge_already_refunded') return null;
    throw error;
  }
}
