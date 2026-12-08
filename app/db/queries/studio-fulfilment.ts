import { eq, sql, type SQL } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, orderItems, orders, products, productVariants } from '@/app/db/schema';
import { ORDER_STATUSES, type OrderStatus } from '@/app/lib/order-status';
import type { ProductStatus } from '@/app/lib/types';
import { PLACEHOLDER_IMAGE } from '@/app/lib/utils';
import { optionNames, variantLabel, variantOptions } from '@/app/lib/variants';

import { getOrder } from './orders';
import { getRecentEvents, lowStockThreshold, type Actor } from './studio';

/**
 * The studio's order detail and inventory. Callers must have checked requireAdmin() or
 * requireAdminPage(). Order moves and refunds are written by queries/orders.ts, each with its
 * activity record in the same statement.
 */

/* Orders ------------------------------------------------------------------------------------- */

/**
 * One order for the studio: the order as recorded, its account and payment, its tracking and
 * refunds, and its whole history (moves, refunds, notes), newest first. Null if unknown.
 */
export async function getStudioOrder(id: string) {
  const [order, [meta], events] = await Promise.all([
    getOrder(id),
    db
      .select({
        userId: orders.userId,
        paymentIntentId: orders.stripePaymentIntentId,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .where(eq(orders.id, id)),
    getRecentEvents(200, { type: 'order', id }),
  ]);
  if (!order || !meta) return null;
  return {
    ...order,
    status: order.status as OrderStatus,
    userId: meta.userId,
    paymentIntentId: meta.paymentIntentId,
    refundId: (order.payment_info as { refund_id?: string } | null)?.refund_id ?? null,
    updatedAt: meta.updatedAt.toISOString(),
    events,
  };
}

export type StudioOrder = NonNullable<Awaited<ReturnType<typeof getStudioOrder>>>;

export interface OrderListQuery {
  /** Order number (the first characters of its id), customer email or name. */
  q?: string;
  status?: OrderStatus;
  page: number;
  pageSize: number;
}

/**
 * The order queue, newest first: one page, the total matching, and how many orders are in each
 * status (for the filter tabs, ignoring the status filter itself).
 */
export async function listStudioOrders(query: OrderListQuery) {
  const conditions: SQL[] = [];
  if (query.q) {
    const text = query.q.trim();
    const pattern = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const ref = text.replace(/^#/, '').toLowerCase();
    conditions.push(sql`(
      o.customer_email ilike ${pattern}
      or o.customer_name ilike ${pattern}
      or o.shipping_address->>'fullName' ilike ${pattern}
      ${/^[0-9a-f]{4,36}$/.test(ref) ? sql`or o.id::text like ${`${ref}%`}` : sql``}
    )`);
  }
  const search = conditions.length ? sql.join(conditions, sql` and `) : sql`true`;
  const filtered = query.status ? sql`${search} and o.status = ${query.status}` : search;

  const [{ rows }, { rows: counts }] = await Promise.all([
    db.execute<{
      id: string;
      created_at: string;
      status: OrderStatus;
      total: string;
      customer_name: string | null;
      customer_email: string | null;
      ship_to: string | null;
      units: number | null;
      lines: string | null;
      refunded: boolean;
    }>(sql`
      select o.id, o.created_at, o.status, o.total, o.customer_name, o.customer_email,
        concat_ws(', ', o.shipping_address->>'city', o.shipping_address->>'state',
          o.shipping_address->>'country') as ship_to,
        i.units, i.lines, (o.payment_info->>'refund_id') is not null as refunded
      from ${orders} o
      left join (
        select order_id, sum(quantity)::int as units,
          string_agg(quantity || ' × ' || product_name, ', ' order by product_name) as lines
        from ${orderItems} group by order_id
      ) i on i.order_id = o.id
      where ${filtered}
      order by o.created_at desc, o.id
      limit ${query.pageSize} offset ${(query.page - 1) * query.pageSize}`),
    db.execute<{ status: OrderStatus; count: number }>(sql`
      select o.status, count(*)::int as count from ${orders} o where ${search} group by o.status`),
  ]);

  const byStatus = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
    OrderStatus,
    number
  >;
  for (const row of counts) byStatus[row.status] = row.count;
  const all = Object.values(byStatus).reduce((sum, count) => sum + count, 0);

  return {
    items: rows.map((row) => ({
      id: row.id,
      createdAt: new Date(row.created_at).toISOString(),
      status: row.status,
      total: Number(row.total),
      customer: row.customer_name || row.customer_email || 'Customer',
      email: row.customer_email,
      shipTo: row.ship_to,
      units: row.units ?? 0,
      lines: row.lines ?? '',
      refunded: row.refunded,
    })),
    total: query.status ? byStatus[query.status] : all,
    byStatus,
    all,
  };
}

/** An internal note in the order's history; false if there is no such order. One statement. */
export async function addOrderNote(actor: Actor, orderId: string, note: string) {
  const { rows } = await db.execute(sql`
    insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
    select ${actor.id}, ${actor.email ?? ''}, 'order.note', 'order', o.id,
      jsonb_build_object('note', ${note}::text)
    from ${orders} o where o.id = ${orderId}
    returning id`);
  return rows.length === 1;
}

/* Inventory ---------------------------------------------------------------------------------- */

export const INVENTORY_SORTS = ['stock', 'name', 'sold', 'updated'] as const;
export type InventorySort = (typeof INVENTORY_SORTS)[number];
/** Recent sales are counted over this many days, from orders that were not cancelled or refunded. */
export const SALES_WINDOW_DAYS = 30;

export interface InventoryQuery {
  q?: string;
  /** `sale`: variants customers can buy (product on sale, variant active). `all`: every variant. */
  show: 'sale' | 'all';
  stock?: 'low' | 'out' | 'in';
  sort: InventorySort;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

const optionLabel = (row: {
  option1_name: string | null;
  option2_name: string | null;
  option1_value: string | null;
  option2_value: string | null;
}) =>
  variantLabel(
    variantOptions(optionNames(row.option1_name, row.option2_name), {
      option1: row.option1_value,
      option2: row.option2_value,
    })
  );

/** One page of variants with their stock and recent sales, filtered and sorted in the database. */
export async function listInventory(query: InventoryQuery) {
  const lowStock = await lowStockThreshold();
  const sales = sql`(
    select oi.variant_id, sum(oi.quantity)::int as sold
    from ${orderItems} oi join ${orders} o on o.id = oi.order_id
    where o.status in ('processing', 'shipped', 'delivered')
      and o.created_at > now() - make_interval(days => ${SALES_WINDOW_DAYS})
    group by oi.variant_id
  ) s`;

  const conditions: SQL[] = [];
  if (query.show === 'sale') conditions.push(sql`p.status = 'active' and v.is_active`);
  if (query.q) {
    const pattern = `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(sql`(p.name ilike ${pattern} or v.sku ilike ${pattern})`);
  }
  if (query.stock === 'out') conditions.push(sql`v.stock = 0`);
  if (query.stock === 'low') conditions.push(sql`v.stock between 1 and ${lowStock}`);
  if (query.stock === 'in') conditions.push(sql`v.stock > ${lowStock}`);
  const where = conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;

  const order = {
    stock: sql`v.stock`,
    name: sql`lower(p.name)`,
    sold: sql`coalesce(s.sold, 0)`,
    updated: sql`v.updated_at`,
  }[query.sort];
  const direction = query.dir === 'desc' ? sql`desc nulls last` : sql`asc nulls last`;

  const [{ rows }, { rows: totals }] = await Promise.all([
    db.execute<{
      id: string;
      product_id: string;
      name: string;
      status: ProductStatus;
      imageurl: string | null;
      option1_name: string | null;
      option2_name: string | null;
      option1_value: string | null;
      option2_value: string | null;
      sku: string | null;
      price: string;
      stock: number;
      is_active: boolean;
      updated_at: string;
      sold: number | null;
    }>(sql`
      select v.id, v.product_id, p.name, p.status, p.imageurl, p.option1_name, p.option2_name,
        v.option1_value, v.option2_value, v.sku, v.price, v.stock, v.is_active, v.updated_at,
        s.sold
      from ${productVariants} v
      join ${products} p on p.id = v.product_id
      left join ${sales} on s.variant_id = v.id
      ${where}
      order by ${order} ${direction}, lower(p.name), v.position, v.id
      limit ${query.pageSize} offset ${(query.page - 1) * query.pageSize}`),
    db.execute<{ total: number }>(sql`
      select count(*)::int as total
      from ${productVariants} v join ${products} p on p.id = v.product_id
      ${where}`),
  ]);

  return {
    total: Number(totals[0]?.total ?? 0),
    lowStock,
    items: rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      name: row.name,
      status: row.status,
      image: row.imageurl || PLACEHOLDER_IMAGE,
      variant: optionLabel(row),
      sku: row.sku,
      price: Number(row.price),
      stock: Number(row.stock),
      isActive: row.is_active,
      onSale: row.status === 'active' && row.is_active,
      sold: Number(row.sold ?? 0),
      updatedAt: new Date(row.updated_at).toISOString(),
    })),
  };
}

/**
 * The inventory's headline figures, for variants customers can buy, and what waits to be packed
 * (paid orders took their stock when they were recorded).
 */
export async function getInventorySummary() {
  const lowStock = await lowStockThreshold();
  const { rows } = await db.execute<{
    variants: number;
    units: number;
    value: string;
    low: number;
    out: number;
    to_pack_units: number;
    to_pack_orders: number;
  }>(sql`
    select
      count(*)::int as variants,
      coalesce(sum(v.stock), 0)::int as units,
      coalesce(sum(v.stock * v.price), 0) as value,
      count(*) filter (where v.stock between 1 and ${lowStock})::int as low,
      count(*) filter (where v.stock = 0)::int as out,
      (select coalesce(sum(oi.quantity), 0)::int from ${orderItems} oi
        join ${orders} o on o.id = oi.order_id where o.status = 'processing') as to_pack_units,
      (select count(*)::int from ${orders} where status = 'processing') as to_pack_orders
    from ${productVariants} v join ${products} p on p.id = v.product_id
    where p.status = 'active' and v.is_active`);
  const row = rows[0];
  return {
    variants: Number(row.variants),
    units: Number(row.units),
    value: Number(row.value),
    low: Number(row.low),
    out: Number(row.out),
    toPack: { units: Number(row.to_pack_units), orders: Number(row.to_pack_orders) },
    lowStock,
  };
}

/** The newest manual stock changes, with the product and variant each was made to. */
export async function getStockMovements(limit: number) {
  const { rows } = await db.execute<{
    id: string;
    actor_email: string;
    action: string;
    changes: Record<string, unknown>;
    reason: string | null;
    created_at: string;
    product_id: string | null;
    name: string | null;
    option1_name: string | null;
    option2_name: string | null;
    option1_value: string | null;
    option2_value: string | null;
  }>(sql`
    select e.id, e.actor_email, e.action, e.changes, e.reason, e.created_at,
      p.id as product_id, p.name, p.option1_name, p.option2_name, v.option1_value, v.option2_value
    from ${adminEvents} e
    left join ${productVariants} v on v.id = e.entity_id
    left join ${products} p on p.id = v.product_id
    where e.entity_type = 'variant' and e.action in ('inventory.add', 'inventory.remove')
    order by e.created_at desc
    limit ${limit}`);
  return rows.map((row) => {
    const stock = row.changes.stock as [number, number] | undefined;
    return {
      id: row.id,
      actor: row.actor_email,
      added: row.action === 'inventory.add',
      productId: row.product_id,
      name: row.name ?? 'a deleted product',
      variant: optionLabel(row),
      from: stock?.[0] ?? null,
      to: stock?.[1] ?? null,
      reason: row.reason,
      createdAt: new Date(row.created_at).toISOString(),
    };
  });
}
