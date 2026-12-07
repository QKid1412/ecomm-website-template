/** The order lifecycle, shared by server and UI. `refunded` is set only at fulfilment. */
export const ORDER_STATUSES = [
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Where an administrator may move an order from each status. Cancelling refunds and restocks. */
export const NEXT_STATUSES: Record<OrderStatus, readonly OrderStatus[]> = {
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

export const isOrderStatus = (value: unknown): value is OrderStatus =>
  ORDER_STATUSES.includes(value as OrderStatus);
