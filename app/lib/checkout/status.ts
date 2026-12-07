import { after } from 'next/server';

import { getOrder, getOrderState, moveOrder, recordRefund } from '@/app/db/queries/orders';
import { HttpError } from '@/app/lib/api';
import { sendEmail } from '@/app/lib/email';
import { NEXT_STATUSES, type OrderStatus } from '@/app/lib/order-status';
import { announceRestock } from '@/app/lib/stock-alerts';
import { refundInFull } from '@/app/lib/stripe-server';

import { composeOrderEmail, type OrderEmailKind } from './order-email';

/**
 * An administrator's status change. Cancelling restocks in the same statement, then refunds the
 * payment in full; repeating a cancellation retries only the refund, which Stripe deduplicates.
 */
export async function changeOrderStatus(orderId: string, to: OrderStatus) {
  const order = await getOrderState(orderId);
  if (!order) throw new HttpError(404, 'Order not found');

  const retryingRefund = order.status === 'cancelled' && to === 'cancelled';
  if (!retryingRefund) {
    if (!NEXT_STATUSES[order.status]?.includes(to)) {
      throw new HttpError(409, `A ${order.status} order cannot be marked ${to}`);
    }
    if (!(await moveOrder(orderId, order.status, to))) {
      throw new HttpError(409, 'The order changed in the meantime. Reload and try again.');
    }
    if (to === 'shipped') notifyCustomer(orderId, 'shipped');
    if (to === 'cancelled') {
      for (const item of (await getOrder(orderId))?.items ?? []) {
        if (item.variant_id) announceRestock(item.variant_id);
      }
    }
  }

  if (to === 'cancelled' && order.paymentIntentId) {
    const refund = await refundInFull(
      order.paymentIntentId,
      `cancel-${orderId}`,
      'cancelled'
    ).catch((error) => {
      console.error(`Refund for cancelled order ${orderId} failed`, error);
      const message = 'The order is cancelled but the refund failed. Try the refund again.';
      throw new HttpError(502, message, { code: 'REFUND_FAILED' });
    });
    // The first recorded refund announces the cancellation; retries stay silent.
    if (await recordRefund(orderId, refund?.id ?? 'already_refunded')) {
      notifyCustomer(orderId, 'cancelled');
    }
  }
}

/** Emails the customer after the response is sent; a failed email never fails the request. */
export function notifyCustomer(orderId: string, kind: OrderEmailKind) {
  after(async () => {
    try {
      const order = await getOrder(orderId);
      const to = (order?.shipping_address as { email?: string } | undefined)?.email;
      if (order && to) await sendEmail({ to, ...composeOrderEmail(kind, order) });
    } catch (error) {
      console.error(`Order email (${kind}) for ${orderId} failed`, error);
    }
  });
}
