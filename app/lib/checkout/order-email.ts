import { formatPrice } from '../format';
import { siteUrl } from '../site';
import type { Tracking } from '../tracking';

/**
 * Emails for an order's milestones: to the customer, and to the store about a paid order. Pure:
 * the caller loads the order and sends. A link on a line of its own becomes the HTML email's
 * button (see email-html.ts).
 */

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

interface OwnerOrder extends EmailOrder {
  shipping_address?: unknown;
}

const itemName = (item: EmailOrder['items'][number]) =>
  `${item.product.name}${item.variant ? ` (${item.variant})` : ''}`;

/** The note to the store's contact address about a paid order. */
export function composeOwnerOrderEmail(order: OwnerOrder) {
  const ref = order.id.slice(0, 8).toUpperCase();
  const address = (order.shipping_address ?? {}) as Record<string, unknown>;
  const field = (key: string) => (typeof address[key] === 'string' ? (address[key] as string) : '');
  const customer = [field('fullName'), field('email')].filter(Boolean).join(', ');
  const place = [field('city'), field('state'), field('country')].filter(Boolean).join(', ');
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const lines = order.items.map((item) => `  ${item.quantity} × ${itemName(item)}`).join('\n');
  const code = order.discount ? ` (code ${order.discount.code})` : '';
  const who = customer ? `For ${customer}${place ? `, shipping to ${place}` : ''}.` : '';
  return {
    subject: `New order ${ref} — ${formatPrice(order.total)}`,
    text: [
      `A new order has been paid: ${count} ${count === 1 ? 'item' : 'items'}, ${formatPrice(order.total)}${code}.`,
      lines,
      who,
      `${siteUrl()}/admin/orders/${order.id}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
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
        `  ${item.quantity} × ${itemName(item)} — ${formatPrice(item.price * item.quantity)}`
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
  const refundTiming = 'Refunds can take 5–10 business days to appear.';

  switch (kind) {
    case 'confirmed':
      return {
        subject: `Your order ${ref}`,
        text: `Thank you. We have received your order.\n\n${lines}\n\n${totals}\n\nWe will write again when it ships.\n\n${link}`,
      };
    case 'shipped':
      return {
        subject: `Order ${ref} is on its way`,
        text: `Your order has shipped.\n\n${lines}\n\n${shipment}${link}`,
      };
    case 'tracking':
      return {
        subject: `Tracking for order ${ref}`,
        text: `Here is the tracking for your order.\n\n${shipment}${link}`,
      };
    case 'cancelled':
      return {
        subject: `Order ${ref} was cancelled`,
        text: `Your order was cancelled and ${formatPrice(order.total)} refunded to your card. ${refundTiming}\n\n${link}`,
      };
    case 'refunded':
      return {
        subject: `Order ${ref}: a product sold out`,
        text: `A product in your order sold out just before your payment completed, so nothing was sent and ${formatPrice(order.total)} was refunded to your card in full. ${refundTiming}\n\n${link}`,
      };
    case 'returned':
      return {
        subject: `Order ${ref} has been refunded`,
        text: `We have refunded ${formatPrice(order.total)} for your order to your card in full. ${refundTiming}\n\n${link}`,
      };
  }
}
