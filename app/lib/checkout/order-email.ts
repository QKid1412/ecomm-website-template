import { formatPrice } from '../format';
import { siteUrl } from '../site';
import type { Tracking } from '../tracking';

/** Customer emails for an order's milestones. Pure: the caller loads the order and sends. */

/**
 * refunded: sold out at payment · returned: refunded in full after it shipped · tracking: new or
 * corrected tracking for an order that has already shipped.
 */
export type OrderEmailKind =
  | 'confirmed'
  | 'shipped'
  | 'tracking'
  | 'cancelled'
  | 'refunded'
  | 'returned';

interface EmailOrder {
  id: string;
  total: number;
  shipping: number;
  discount?: { code: string; amount: number } | null;
  items: { product: { name: string }; variant: string; quantity: number; price: number }[];
}

export function composeOrderEmail(
  kind: OrderEmailKind,
  order: EmailOrder,
  tracking?: Tracking | null
) {
  const ref = order.id.slice(0, 8).toUpperCase();
  const link = `${siteUrl()}/orders/${order.id}`;
  const lines = order.items
    .map(
      (item) =>
        `  ${item.quantity} × ${item.product.name}${item.variant ? ` (${item.variant})` : ''} — ${formatPrice(item.price * item.quantity)}`
    )
    .join('\n');
  const totals = [
    order.discount
      ? `Discount ${order.discount.code} −${formatPrice(order.discount.amount)}`
      : null,
    `Shipping ${order.shipping === 0 ? 'free' : formatPrice(order.shipping)}`,
    `Total ${formatPrice(order.total)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const shipment = tracking
    ? `Tracking: ${tracking.carrier ? `${tracking.carrier} ` : ''}${tracking.number}\n\n`
    : '';

  switch (kind) {
    case 'confirmed':
      return {
        subject: `Your order ${ref}`,
        text: `Thank you. We have received your order.\n\n${lines}\n\n${totals}\n\nWe will write again when it ships. Your order: ${link}`,
      };
    case 'shipped':
      return {
        subject: `Order ${ref} is on its way`,
        text: `Your order has shipped.\n\n${lines}\n\n${shipment}Your order: ${link}`,
      };
    case 'tracking':
      return {
        subject: `Tracking for order ${ref}`,
        text: `Here is the tracking for your order.

${shipment}Your order: ${link}`,
      };
    case 'cancelled':
      return {
        subject: `Order ${ref} was cancelled`,
        text: `Your order was cancelled and ${formatPrice(order.total)} refunded to your card. Refunds can take 5–10 business days to appear.\n\nYour order: ${link}`,
      };
    case 'refunded':
      return {
        subject: `Order ${ref}: a product sold out`,
        text: `A product in your order sold out just before your payment completed, so nothing was sent and ${formatPrice(order.total)} was refunded to your card in full. Refunds can take 5–10 business days to appear.\n\nYour order: ${link}`,
      };
    case 'returned':
      return {
        subject: `Order ${ref} has been refunded`,
        text: `We have refunded ${formatPrice(order.total)} for your order to your card in full. Refunds can take 5–10 business days to appear.\n\nYour order: ${link}`,
      };
  }
}
