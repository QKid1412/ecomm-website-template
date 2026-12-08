import { after } from 'next/server';

import {
  getOrder,
  getOrderState,
  getOrderStateByPaymentIntent,
  moveOrder,
  recordPartialRefund,
  recordRefund,
  STRIPE_ACTOR,
  type OrderActor,
} from '@/app/db/queries/orders';
import { getSettings } from '@/app/db/queries/settings';
import { HttpError } from '@/app/lib/api';
import { sendEmail } from '@/app/lib/email';
import { NEXT_STATUSES, type OrderStatus } from '@/app/lib/order-status';
import { announceRestock } from '@/app/lib/stock-alerts';
import type { OrderUpdate } from '@/app/lib/studio/order-input';
import { refreshShop } from '@/app/lib/studio/refresh';
import { refundInFull, stripe } from '@/app/lib/stripe-server';
import type { Tracking } from '@/app/lib/tracking';

import { composeOrderEmail, composeOwnerOrderEmail, type OrderEmailKind } from './order-email';

/**
 * An administrator's status change, recorded with who made it (and why, when given). Shipping
 * stores the tracking and emails the customer unless told not to. Cancelling restocks in the same
 * statement, then refunds the payment in full; refunding a shipped or delivered order (a return)
 * refunds in full without restocking. Repeating either retries only a refund that was not
 * recorded, which Stripe deduplicates. Returns whether stock changed (the shop must then be
 * refreshed).
 */
export async function changeOrderStatus(
  actor: OrderActor,
  orderId: string,
  update: OrderUpdate
): Promise<{ restocked: boolean }> {
  const to = update.status;
  const order = await getOrderState(orderId);
  if (!order) throw new HttpError(404, 'Order not found');

  const refunding = to === 'cancelled' || to === 'refunded';
  const retryingRefund = refunding && order.status === to;
  if (retryingRefund && to === 'refunded' && order.refundId) {
    throw new HttpError(409, 'This order has already been refunded');
  }
  if (!retryingRefund) {
    if (!NEXT_STATUSES[order.status]?.includes(to)) {
      throw new HttpError(409, `A ${order.status} order cannot be marked ${to}`);
    }
    const tracking: Tracking | null =
      to === 'shipped' && update.trackingNumber
        ? { carrier: update.carrier, number: update.trackingNumber }
        : null;
    const changes = to === 'shipped' ? { notified: update.notify } : {};
    if (
      !(await moveOrder(actor, orderId, order.status, to, {
        tracking,
        changes,
        reason: update.reason,
      }))
    ) {
      throw new HttpError(409, 'The order changed in the meantime. Reload and try again.');
    }
    if (to === 'shipped' && update.notify) notifyCustomer(orderId, 'shipped', tracking);
    if (to === 'cancelled') await announceOrderRestock(orderId);
  }

  if (refunding && order.paymentIntentId) {
    const cancelling = to === 'cancelled';
    const refund = await refundInFull(
      order.paymentIntentId,
      `${cancelling ? 'cancel' : 'return'}-${orderId}`,
      cancelling ? 'cancelled' : 'returned'
    ).catch((error) => {
      console.error(`Refund for ${to} order ${orderId} failed`, error);
      const message = `The order is marked ${to} but the refund failed. Try the refund again.`;
      throw new HttpError(502, message, { code: 'REFUND_FAILED' });
    });
    // The first recorded refund tells the customer; retries (and Stripe's echo) stay silent.
    if (await recordRefund(actor, orderId, refund?.id ?? 'already_refunded')) {
      notifyCustomer(orderId, cancelling ? 'cancelled' : 'returned');
    }
  }
  return { restocked: to === 'cancelled' && !retryingRefund };
}

async function announceOrderRestock(orderId: string) {
  for (const item of (await getOrder(orderId))?.items ?? []) {
    if (item.variant_id) announceRestock(item.variant_id);
  }
}

/**
 * Stripe → store for a refund made anywhere (the studio's own refunds echo back too). The charge
 * is re-read from Stripe, so only its current state counts. A full refund the order does not know
 * about yet cancels it (restocking) before it ships, or marks it refunded after; either way the
 * refund is recorded once and the customer told once. A partial refund raises the order's
 * refunded amount and is noted in its history; nothing else changes. Returns what happened, for
 * the webhook's answer.
 */
export async function reconcileStripeRefund(chargeId: string): Promise<string> {
  const charge = await stripe.charges.retrieve(chargeId).catch((error) => {
    if (error?.code === 'resource_missing') return null;
    throw error;
  });
  const paymentIntentId =
    typeof charge?.payment_intent === 'string' ? charge.payment_intent : charge?.payment_intent?.id;
  if (!charge || !paymentIntentId) return 'not a payment from this store';
  const order = await getOrderStateByPaymentIntent(paymentIntentId);
  if (!order) return 'no order for this payment';
  if (order.refundId) return 'refund already recorded';

  if (!charge.refunded) {
    if (charge.amount_refunded <= 0) return 'nothing refunded';
    return (await recordPartialRefund(order.id, charge.amount_refunded))
      ? 'partial refund noted'
      : 'partial refund already noted';
  }

  const to: OrderStatus | null =
    order.status === 'processing'
      ? 'cancelled'
      : order.status === 'shipped' || order.status === 'delivered'
        ? 'refunded'
        : null;
  if (to) {
    const moved = await moveOrder(STRIPE_ACTOR, order.id, order.status, to, {
      reason: 'Refunded in Stripe',
    });
    // Changed in the meantime: let Stripe retry against the new state.
    if (!moved) throw new Error(`Order ${order.id} changed while reconciling a refund`);
    if (to === 'cancelled') {
      await announceOrderRestock(order.id);
      refreshShop();
    }
  }
  const [refund] = (await stripe.refunds.list({ charge: charge.id, limit: 1 })).data;
  if (await recordRefund(STRIPE_ACTOR, order.id, refund?.id ?? 'stripe')) {
    notifyCustomer(order.id, (to ?? order.status) === 'cancelled' ? 'cancelled' : 'returned');
  }
  return to ? `order ${to}` : 'refund recorded';
}

/** Emails the customer after the response is sent; a failed email never fails the request. */
export function notifyCustomer(orderId: string, kind: OrderEmailKind, tracking?: Tracking | null) {
  after(async () => {
    try {
      const order = await getOrder(orderId);
      const to = (order?.shipping_address as { email?: string } | undefined)?.email;
      if (order && to) {
        await sendEmail({ to, ...composeOrderEmail(kind, order, tracking ?? order.tracking) });
      }
    } catch (error) {
      console.error(`Order email (${kind}) for ${orderId} failed`, error);
    }
  });
}

/** Emails the store's contact address about a paid order, when Settings asks for it. */
export function notifyOwner(orderId: string) {
  after(async () => {
    try {
      const { contactEmail, notifications } = await getSettings();
      if (!contactEmail || !notifications.newOrders) return;
      const order = await getOrder(orderId);
      if (order) await sendEmail({ to: contactEmail, ...composeOwnerOrderEmail(order) });
    } catch (error) {
      console.error(`New-order email for ${orderId} failed`, error);
    }
  });
}
