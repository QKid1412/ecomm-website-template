/**
 * The order lifecycle, shared by server and UI. `refunded` means the payment was returned without
 * a cancellation: at fulfilment (a product sold out), after shipping (a return), or from Stripe.
 */
export const ORDER_STATUSES = [
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Where an administrator may move an order from each status. Cancelling (before shipping) refunds
 * and restocks; refunding a shipped order refunds only: returned products are restocked by hand.
 */
export const NEXT_STATUSES: Record<OrderStatus, readonly OrderStatus[]> = {
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export const isOrderStatus = (value: unknown): value is OrderStatus =>
  ORDER_STATUSES.includes(value as OrderStatus);
