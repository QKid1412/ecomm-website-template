import { sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { orderItems, orders, profiles, roles, userRoles } from '@/app/db/schema';
import type { OrderStatus } from '@/app/lib/order-status';

/**
 * Customers for the studio: read-only. Spend counts orders that were kept (processing, shipped,
 * delivered) net of partial refunds — the same rule as the overview's revenue. Callers must have
 * checked requireAdmin()/requireAdminPage().
 */

export const CUSTOMER_SORTS = ['recent', 'spent', 'orders', 'joined'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export interface CustomerListQuery {
  q?: string;
  sort: CustomerSort;
  page: number;
  pageSize: number;
}

const KEPT = sql`o.status in ('processing', 'shipped', 'delivered')`;
const NET = sql`o.total - o.refunded_cents / 100.0`;

const ORDER = {
  recent: sql`last_order desc nulls last, p.created_at desc`,
  spent: sql`spent desc, p.created_at desc`,
  orders: sql`order_count desc, p.created_at desc`,
  joined: sql`p.created_at desc`,
} satisfies Record<CustomerSort, unknown>;

const isAdmin = sql`exists (
  select 1 from ${userRoles} ur join ${roles} r on r.id = ur.role_id
  where ur.user_id = p.id and r.name = 'admin')`;

export async function listStudioCustomers(query: CustomerListQuery) {
  const pattern = query.q ? `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const where = pattern
    ? sql`(p.email ilike ${pattern} or p.full_name ilike ${pattern})`
    : sql`true`;
  const [{ rows }, { rows: counted }] = await Promise.all([
    db.execute<{
      id: string;
      email: string;
      full_name: string | null;
      created_at: string;
      verified: boolean;
      admin: boolean;
      order_count: number;
      spent: string;
      last_order: string | null;
    }>(sql`
      select p.id, p.email, p.full_name, p.created_at, p.email_verified_at is not null as verified,
        ${isAdmin} as admin,
        coalesce(s.order_count, 0) as order_count, coalesce(s.spent, 0) as spent, s.last_order
      from ${profiles} p
      left join (
        select o.user_id, count(*) filter (where ${KEPT})::int as order_count,
          coalesce(sum(${NET}) filter (where ${KEPT}), 0) as spent, max(o.created_at) as last_order
        from ${orders} o where o.user_id is not null group by o.user_id
      ) s on s.user_id = p.id
      where ${where}
      order by ${ORDER[query.sort]}, p.id
      limit ${query.pageSize} offset ${(query.page - 1) * query.pageSize}`),
    db.execute<{ total: number }>(
      sql`select count(*)::int as total from ${profiles} p where ${where}`
    ),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.full_name ?? '',
      joinedAt: new Date(row.created_at).toISOString(),
      verified: row.verified,
      admin: row.admin,
      orders: Number(row.order_count),
      spent: Number(row.spent),
      lastOrderAt: row.last_order ? new Date(row.last_order).toISOString() : null,
    })),
    total: Number(counted[0]?.total ?? 0),
  };
}

export async function getStudioCustomer(id: string) {
  const { rows: found } = await db.execute<{
    id: string;
    email: string;
    full_name: string | null;
    phone: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    created_at: string;
    verified: boolean;
    admin: boolean;
  }>(sql`
    select p.id, p.email, p.full_name, p.phone, p.city, p.state, p.country, p.created_at,
      p.email_verified_at is not null as verified, ${isAdmin} as admin
    from ${profiles} p where p.id = ${id}`);
  const profile = found[0];
  if (!profile) return null;

  const { rows: placed } = await db.execute<{
    id: string;
    created_at: string;
    status: OrderStatus;
    total: string;
    refunded_cents: number;
    units: number | null;
  }>(sql`
    select o.id, o.created_at, o.status, o.total, o.refunded_cents,
      (select sum(quantity)::int from ${orderItems} i where i.order_id = o.id) as units
    from ${orders} o where o.user_id = ${id}
    order by o.created_at desc limit 100`);

  const kept = placed.filter((order) =>
    ['processing', 'shipped', 'delivered'].includes(order.status)
  );
  return {
    id: profile.id,
    email: profile.email,
    name: profile.full_name ?? '',
    phone: profile.phone ?? '',
    place: [profile.city, profile.state, profile.country].filter(Boolean).join(', '),
    joinedAt: new Date(profile.created_at).toISOString(),
    verified: profile.verified,
    admin: profile.admin,
    orders: placed.map((order) => ({
      id: order.id,
      createdAt: new Date(order.created_at).toISOString(),
      status: order.status,
      total: Number(order.total),
      refunded: Number(order.refunded_cents) / 100,
      units: order.units ?? 0,
    })),
    stats: {
      orders: kept.length,
      spent: kept.reduce((sum, order) => sum + Number(order.total) - order.refunded_cents / 100, 0),
    },
  };
}
