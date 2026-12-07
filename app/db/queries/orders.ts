import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { orderItems, orders, products, productVariants } from '@/app/db/schema';
import { centsToDecimal } from '@/app/lib/checkout/money';
import type { AppliedDiscount, EncodedLine } from '@/app/lib/checkout/payment';
import type { OrderStatus } from '@/app/lib/order-status';
import { getProductImage, PLACEHOLDER_IMAGE } from '@/app/lib/utils';
import { variantLabel, variantOptions, type VariantOption } from '@/app/lib/variants';

import { getProductsByIds } from './catalogue';
import { redeemDiscount } from './discounts';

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
      // Counted with the order it paid for; a refunded order is recorded without stock or use.
      ...(input.discount && (input.decrementStock ?? true)
        ? [redeemDiscount(input.discount.id)]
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
    .select({ status: orders.status, paymentIntentId: orders.stripePaymentIntentId })
    .from(orders)
    .where(eq(orders.id, orderId));
  return row ? { ...row, status: row.status as OrderStatus } : null;
}

/**
 * Moves an order from `from` to `to`; false if it is no longer `from` (a concurrent change).
 * Cancelling puts its products back in stock in the same statement.
 */
export async function moveOrder(orderId: string, from: OrderStatus, to: OrderStatus) {
  const move = sql`
    update ${orders} set status = ${to}, updated_at = now()
    where id = ${orderId} and status = ${from} returning id`;
  const { rows } = await db.execute(
    to === 'cancelled'
      ? sql`
        with moved as (${move}),
        restocked as (
          update ${productVariants} v set stock = v.stock + i.quantity, updated_at = now()
          from (
            select variant_id, sum(quantity)::int as quantity from ${orderItems}
            where order_id in (select id from moved) and variant_id is not null
            group by variant_id
          ) i
          where v.id = i.variant_id
          returning v.id
        )
        select id from moved`
      : move
  );
  return rows.length === 1;
}

/** Unscoped: for server-side notifications only, never for request-supplied ids. */
export async function getOrder(orderId: string) {
  const [order] = await summarize(await db.select().from(orders).where(eq(orders.id, orderId)));
  return order ?? null;
}

/** Records a cancellation's refund on the order, once; false if one was already recorded. */
export async function recordRefund(orderId: string, refundId: string) {
  const { rows } = await db.execute(sql`
    update ${orders}
    set payment_info = payment_info || ${JSON.stringify({ refund_id: refundId })}::jsonb,
        updated_at = now()
    where id = ${orderId} and payment_info->>'refund_id' is null
    returning id`);
  return rows.length === 1;
}
