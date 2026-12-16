import type Stripe from 'stripe';

import { HttpError } from '@/app/lib/api';
import { fulfilPaymentIntent } from '@/app/lib/checkout/fulfil';
import { fromOtherEnvironment } from '@/app/lib/checkout/payment';
import { reconcileStripeRefund } from '@/app/lib/checkout/status';
import { stripe } from '@/app/lib/stripe-server';

const ok = (body: Record<string, unknown>) => Response.json({ received: true, ...body });

/**
 * Stripe → this store. Records the order for a succeeded payment even if the shopper never returns.
 * The signature proves the event came from Stripe; fulfilPaymentIntent then re-reads the payment
 * and applies the same checks as the browser path. Status codes drive Stripe's retries: 2xx for
 * anything final (recorded, duplicate, not ours, refunded), 5xx only for transient failures.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error('STRIPE_WEBHOOK_SECRET is not set');
    return Response.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await request.text(),
      request.headers.get('stripe-signature') ?? '',
      secret
    );
  } catch {
    return Response.json({ error: 'Invalid signature' }, { status: 400 });
  }

  if (event.type === 'charge.refunded') {
    try {
      return ok({ outcome: await reconcileStripeRefund(event.data.object.id) });
    } catch (error) {
      console.error(`Webhook ${event.id} failed; Stripe will retry`, error);
      return Response.json({ error: 'Temporary failure' }, { status: 500 });
    }
  }
  if (event.type !== 'payment_intent.succeeded') return ok({ ignored: event.type });

  const paymentIntent = event.data.object;
  const userId = paymentIntent.metadata?.userId;
  if (!userId) return ok({ ignored: 'not a checkout payment from this store' });
  // Shared Stripe account: another environment's payment is left entirely to that environment.
  if (fromOtherEnvironment(paymentIntent.metadata)) {
    return ok({ ignored: 'payment from another environment' });
  }

  try {
    return ok({ order: await fulfilPaymentIntent(paymentIntent.id, userId) });
  } catch (error) {
    if (error instanceof HttpError) {
      if (error.extra?.code !== 'ORDER_EXISTS') {
        console.warn(`Webhook ${event.id}: ${paymentIntent.id} not recorded: ${error.message}`);
      }
      return ok({ outcome: error.extra?.code ?? 'rejected' });
    }
    console.error(`Webhook ${event.id} failed; Stripe will retry`, error);
    return Response.json({ error: 'Temporary failure' }, { status: 500 });
  }
}
