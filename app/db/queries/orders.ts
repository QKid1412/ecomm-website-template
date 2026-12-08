import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import {
  adminEvents,
  discountRedemptions,
  discounts,
  orderItems,
  orders,
  products,
  productVariants,
} from '@/app/db/schema';
import { centsToDecimal } from '@/app/lib/checkout/money';
import type { AppliedDiscount, EncodedLine } from '@/app/lib/checkout/payment';
import type { OrderStatus } from '@/app/lib/order-status';
import { getProductImage, PLACEHOLDER_IMAGE } from '@/app/lib/utils';
import { variantLabel, variantOptions, type VariantOption } from '@/app/lib/variants';

import { getProductsByIds } from './catalogue';
import { redeemStatements, releaseReservation } from './discount-reservations';

export class DuplicatePaymentError extends Error {
  constructor() {
    super('This payment has already been recorded as an order');
  }
}

/** Not enough stock, or a paid variant no longer exists: the payment must be refunded. */
export class UnfulfillableOrderError extends Error {
  constructor() {
    super('A product in this order is no longer available');
  }
}

/** The Postgres error behind a driver error, if any. */
function pgError(error: unknown) {
  for (
    let e = error as { code?: string; constraint?: string; cause?: unknown } | undefined;
    e;
    e = e.cause as typeof e
  ) {
    if (e.code) return e;
  }
  return null;
}

export interface OrderLine {
  variantId: string;
  productId: string;
  productName: string;
  variantOptions: VariantOption[];
  sku: string | null;
  quantity: number;
  unitCents: number;
}

/**
 * Paid lines with what they are called today, to be frozen into the order. Throws
 * UnfulfillableOrderError if a variant no longer exists.
 */
export async function snapshotLines(lines: EncodedLine[]): Promise<OrderLine[]> {
  const ids = lines.map((line) => line.id);
  const rows = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      productName: products.name,
      option1Name: products.option1Name,
      option2Name: products.option2Name,
      option1: productVariants.option1Value,
      option2: productVariants.option2Value,
      sku: productVariants.sku,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(inArray(productVariants.id, ids));

  return lines.map((line) => {
    const row = rows.find((candidate) => candidate.variantId === line.id);
    if (!row) throw new UnfulfillableOrderError();
    const names = [row.option1Name, row.option2Name].filter((name): name is string => !!name);
    return {
      variantId: row.variantId,
      productId: row.productId,
      productName: row.productName,
      variantOptions: variantOptions(names, row),
      sku: row.sku,
      quantity: line.quantity,
      unitCents: line.unitCents,
    };
  });
}

/**
 * Order, items and stock decrements in one batch (Neon runs it as a transaction; its HTTP driver
 * has no interactive transactions). A repeated PaymentIntent fails the batch with
 * DuplicatePaymentError; stock that would go negative (CHECK constraint) or a deleted product
 * fails it with UnfulfillableOrderError. Either way nothing is written.
 */
export async function createOrder(input: {
  userId: string;
  customerEmail: string;
  customerName: string;
  totalCents: number;
  shippingCents: number;
  discount: AppliedDiscount | null;
  shippingAddress: unknown;
  paymentInfo: unknown;
  stripePaymentIntentId: string;
  items: OrderLine[];
  status?: OrderStatus;
  decrementStock?: boolean;
}): Promise<{ id: string }> {
  const orderId = crypto.randomUUID();
  const decrements =
    (input.decrementStock ?? true)
      ? input.items.map((item) =>
          db
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} - ${item.quantity}`, updatedAt: new Date() })
            .where(eq(productVariants.id, item.variantId))
        )
      : [];

  try {
    await db.batch([
      db.insert(orders).values({
        id: orderId,
        userId: input.userId,
        customerEmail: input.customerEmail,
        customerName: input.customerName,
        status: input.status ?? 'processing',
        total: centsToDecimal(input.totalCents),
        shippingTotal: centsToDecimal(input.shippingCents),
        discountCode: input.discount?.code ?? null,
        discountTotal: centsToDecimal(input.discount?.cents ?? 0),
        shippingAddress: input.shippingAddress,
        paymentInfo: input.paymentInfo,
        stripePaymentIntentId: input.stripePaymentIntentId,
        // Recorded already refunded (sold out at payment): the whole charge went back.
        refundedCents: input.status === 'refunded' ? input.totalCents : 0,
      }),
      db.insert(orderItems).values(
        input.items.map((item) => ({
          orderId,
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantOptions: item.variantOptions,
          sku: item.sku,
          quantity: item.quantity,
          priceAtTime: centsToDecimal(item.unitCents),
        }))
      ),
      ...decrements,
      // Counted with the order it paid for; a refunded order is recorded without stock or use,
      // and gives its reservation back.
      ...(input.discount
        ? (input.decrementStock ?? true)
          ? redeemStatements(input.discount.id, input.stripePaymentIntentId, input.userId)
          : [releaseReservation(input.stripePaymentIntentId)]
        : []),
    ]);
  } catch (error) {
    const pg = pgError(error);
    if (pg?.code === '23505' && pg.constraint === 'orders_stripe_payment_intent_id_key') {
      throw new DuplicatePaymentError();
    }
    if (
      (pg?.code === '23514' && pg.constraint === 'product_variants_stock_non_negative') ||
      pg?.code === '23503'
    ) {
      throw new UnfulfillableOrderError();
    }
    throw error;
  }
  return { id: orderId };
}

export async function findOrderByPaymentIntent(paymentIntentId: string) {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, paymentIntentId));
  return row ?? null;
}

/** Orders as recorded: names, options, SKUs and prices come from the snapshot, never the live product. */
async function summarize(rows: (typeof orders.$inferSelect)[]) {
  if (rows.length === 0) return [];
  const items = await db
    .select()
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map((o) => o.id)
      )
    );
  const productById = new Map(
    (
      await getProductsByIds([...new Set(items.flatMap((i) => (i.productId ? [i.productId] : [])))])
    ).map((p) => [p.id, p])
  );

  return rows.map((order) => ({
    id: order.id,
    created_at: order.createdAt.toISOString(),
    customer_email: order.customerEmail,
    customer_name: order.customerName,
    status: order.status,
    total: Number(order.total),
    shipping: Number(order.shippingTotal),
    discount: order.discountCode
      ? { code: order.discountCode, amount: Number(order.discountTotal) }
      : null,
    shipping_address: order.shippingAddress,
    payment_info: order.paymentInfo,
    tracking: order.trackingNumber
      ? { carrier: order.carrier, number: order.trackingNumber }
      : null,
    shipped_at: order.shippedAt?.toISOString() ?? null,
    delivered_at: order.deliveredAt?.toISOString() ?? null,
    refunded: order.refundedCents / 100,
    items: items
      .filter((item) => item.orderId === order.id)
      .map((item) => {
        // The live product supplies only a link and a picture, if it still exists.
        const live = item.productId ? productById.get(item.productId) : undefined;
        return {
          product: {
            id: item.productId,
            name: item.productName,
            slug: live?.slug ?? null,
            imageUrl: live ? getProductImage(live) : PLACEHOLDER_IMAGE,
          },
          variant: variantLabel(item.variantOptions),
          options: item.variantOptions,
          variant_id: item.variantId,
          sku: item.sku,
          quantity: item.quantity,
          price: Number(item.priceAtTime),
        };
      }),
  }));
}

export async function getOrdersForUser(userId: string) {
  return summarize(
    await db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt))
  );
}

/** Scoped to its owner: another user's order id returns null. */
export async function getOrderForUser(orderId: string, userId: string) {
  const [order] = await summarize(
    await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
  );
  return order ?? null;
}

/** Every order, newest first, for the studio. */
export async function listOrders(status?: OrderStatus, limit = 200) {
  return summarize(
    await db
      .select()
      .from(orders)
      .where(status ? eq(orders.status, status) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(limit)
  );
}

export async function getOrderState(orderId: string) {
  const [row] = await db
    .select({
      status: orders.status,
      paymentIntentId: orders.stripePaymentIntentId,
      refundId: sql<string | null>`${orders.paymentInfo}->>'refund_id'`,
      refundedCents: orders.refundedCents,
    })
    .from(orders)
    .where(eq(orders.id, orderId));
  return row ? { ...row, status: row.status as OrderStatus } : null;
}

/** The order paid by a PaymentIntent, with what reconciling a refund needs; null if none. */
export async function getOrderStateByPaymentIntent(paymentIntentId: string) {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, paymentIntentId));
  if (!row) return null;
  const state = await getOrderState(row.id);
  return state ? { id: row.id, ...state } : null;
}

/**
 * New or corrected tracking for a shipped or delivered order: the order's tracking columns and
 * an activity record, in one statement. False if the order is not shipped or delivered.
 */
export async function recordTracking(
  actor: OrderActor,
  orderId: string,
  tracking: { carrier: string | null; number: string; notified: boolean }
) {
  const { rows } = await db.execute(sql`
    with before as (
      select id, carrier, tracking_number from ${orders}
      where id = ${orderId} and status in ('shipped', 'delivered')
    ),
    updated as (
      update ${orders} o
      set carrier = ${tracking.carrier}, tracking_number = ${tracking.number}, updated_at = now()
      from before where o.id = before.id
      returning o.id
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, 'order.tracking', 'order', before.id,
        jsonb_build_object(
          'carrier', ${tracking.carrier}::text,
          'tracking_number', ${tracking.number}::text,
          'previous', nullif(concat_ws(' ', before.carrier, before.tracking_number), ''),
          'notified', ${tracking.notified}::boolean
        )
      from before
      returning id
    )
    select id from updated`);
  return rows.length === 1;
}

/** Who changed an order: an administrator, or Stripe itself (a refund made in its dashboard). */
export interface OrderActor {
  id: string | null;
  email: string | null;
}

export const STRIPE_ACTOR: OrderActor = { id: null, email: 'stripe' };

const MOVE_ACTIONS: Record<OrderStatus, string> = {
  processing: 'order.reopen',
  shipped: 'order.ship',
  delivered: 'order.deliver',
  cancelled: 'order.cancel',
  refunded: 'order.return',
};

/**
 * Moves an order from `from` to `to`; false if it is no longer `from` (a concurrent change).
 * The same statement stamps the shipment, writes the activity record and, when cancelling, puts
 * the products back in stock: there is never a move without its record or a cancellation without
 * its restock.
 */
export async function moveOrder(
  actor: OrderActor,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  details: {
    tracking?: { carrier: string | null; number: string } | null;
    changes?: Record<string, unknown>;
    reason?: string | null;
  } = {}
) {
  const tracking = details.tracking ?? null;
  const changes = JSON.stringify({
    status: [from, to],
    ...(tracking ? { carrier: tracking.carrier, tracking_number: tracking.number } : {}),
    ...details.changes,
  });
  const stamps =
    to === 'shipped'
      ? sql`, shipped_at = now(), carrier = ${tracking?.carrier ?? null},
          tracking_number = ${tracking?.number ?? null}`
      : to === 'delivered'
        ? sql`, delivered_at = now()`
        : sql``;
  const restock =
    to === 'cancelled'
      ? sql`,
        restocked as (
          update ${productVariants} v set stock = v.stock + i.quantity, updated_at = now()
          from (
            select variant_id, sum(quantity)::int as quantity from ${orderItems}
            where order_id in (select id from moved) and variant_id is not null
            group by variant_id
          ) i
          where v.id = i.variant_id
          returning v.id
        )`
      : sql``;
  // A cancelled or refunded order gives its use of a discount code back.
  const release =
    to === 'cancelled' || to === 'refunded'
      ? sql`,
        released as (
          update ${discountRedemptions} r set status = 'released', updated_at = now()
          from ${orders} o
          where o.id in (select id from moved)
            and r.payment_intent_id = o.stripe_payment_intent_id
            and r.status = 'redeemed'
          returning r.discount_id
        ),
        uncounted as (
          update ${discounts} d set redemptions = greatest(d.redemptions - 1, 0), updated_at = now()
          from released where d.id = released.discount_id
          returning d.id
        )`
      : sql``;
  const { rows } = await db.execute(sql`
    with moved as (
      update ${orders} set status = ${to}, updated_at = now()${stamps}
      where id = ${orderId} and status = ${from} returning id
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes, reason)
      select ${actor.id}, ${actor.email ?? ''}, ${MOVE_ACTIONS[to]}, 'order', moved.id,
        ${changes}::jsonb, ${details.reason ?? null}
      from moved
      returning id
    )${restock}${release}
    select id from moved`);
  return rows.length === 1;
}

/** Unscoped: for server-side notifications only, never for request-supplied ids. */
export async function getOrder(orderId: string) {
  const [order] = await summarize(await db.select().from(orders).where(eq(orders.id, orderId)));
  return order ?? null;
}

/**
 * Records an order's full refund (a cancellation's, or one made in Stripe) on the order, once,
 * with its activity record in the same statement; false if one was already recorded.
 */
export async function recordRefund(actor: OrderActor, orderId: string, refundId: string) {
  const { rows } = await db.execute(sql`
    with refunded as (
      update ${orders}
      set payment_info = payment_info || ${JSON.stringify({ refund_id: refundId })}::jsonb,
          refunded_cents = round(total * 100)::int,
          updated_at = now()
      where id = ${orderId} and payment_info->>'refund_id' is null
      returning id, total
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, 'order.refund', 'order', refunded.id,
        jsonb_build_object('refund_id', ${refundId}::text, 'amount', refunded.total)
      from refunded
      returning id
    )
    select id from refunded`);
  return rows.length === 1;
}

/**
 * A partial refund made in Stripe: the order's refunded amount rises to what Stripe reports, noted
 * once per new amount. The status stays: only a full refund changes it. False if already noted.
 */
export async function recordPartialRefund(orderId: string, refundedCents: number) {
  const { rows } = await db.execute(sql`
    with noted as (
      update ${orders} set refunded_cents = ${refundedCents}, updated_at = now()
      where id = ${orderId} and refunded_cents < ${refundedCents}
      returning id
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select null, 'stripe', 'order.partial_refund', 'order', noted.id,
        jsonb_build_object('amount', ${refundedCents / 100}::numeric, 'partial', true)
      from noted
      returning id
    )
    select id from noted`);
  return rows.length === 1;
}
