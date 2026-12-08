import { desc, eq, getTableColumns, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, discountRedemptions, discounts } from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';
import type { DiscountKind, DiscountRule } from '@/app/lib/checkout/discounts';

type Row = typeof discounts.$inferSelect & { reserved: number };

const toRule = (row: Row): DiscountRule => ({
  id: row.id,
  code: row.code,
  kind: row.kind as DiscountKind,
  value: row.value,
  minSubtotalCents: row.minSubtotalCents,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  maxRedemptions: row.maxRedemptions,
  redemptions: row.redemptions,
  reserved: row.reserved,
  isActive: row.isActive,
});

/** Checkouts holding a use of the code right now, other than `exceptUser`'s own. */
const reservedCount = (exceptUser?: string) =>
  sql<number>`(select count(*)::int from ${discountRedemptions} r
    where r.discount_id = ${discounts.id} and r.status = 'reserved'
    ${exceptUser ? sql`and r.user_id is distinct from ${exceptUser}::uuid` : sql``})`;

/**
 * `code` must already be normalised (upper-case). The customer's own hold on the code is not
 * counted against them (it gives way when they start a new payment).
 */
export async function findDiscountByCode(
  code: string,
  userId?: string
): Promise<DiscountRule | null> {
  const [row] = await db
    .select({ ...getTableColumns(discounts), reserved: reservedCount(userId) })
    .from(discounts)
    .where(eq(discounts.code, code));
  return row ? toRule(row) : null;
}

/* Studio -------------------------------------------------------------------------------------- */

export async function listDiscounts() {
  const rows = await db
    .select({ ...getTableColumns(discounts), reserved: reservedCount() })
    .from(discounts)
    .orderBy(desc(discounts.createdAt));
  return rows.map((row) => ({
    ...toRule(row),
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
  }));
}

export type StudioDiscount = Awaited<ReturnType<typeof listDiscounts>>[number];

export interface DiscountInput {
  code: string;
  kind: DiscountKind;
  value: number;
  minSubtotalCents: number;
  startsAt: Date | null;
  endsAt: Date | null;
  maxRedemptions: number | null;
  isActive: boolean;
}

type Actor = { id: string; email: string | null };

const event = (actor: Actor, action: string, id: string, changes: Record<string, unknown>) =>
  db.insert(adminEvents).values({
    actorId: actor.id,
    actorEmail: actor.email ?? '',
    action,
    entityType: 'discount',
    entityId: id,
    changes,
  });

function rethrow(error: unknown): never {
  for (
    let e = error as { code?: string; cause?: unknown } | undefined;
    e;
    e = e.cause as typeof e
  ) {
    if (e.code === '23505') {
      throw new HttpError(409, 'Some fields need attention', {
        fields: { code: 'Another discount already uses this code' },
      });
    }
  }
  throw error;
}

const serialise = (input: DiscountInput) => ({
  ...input,
  startsAt: input.startsAt?.toISOString() ?? null,
  endsAt: input.endsAt?.toISOString() ?? null,
});

export async function createDiscount(actor: Actor, input: DiscountInput) {
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(discounts).values({ id, ...input }),
      event(actor, 'discount.create', id, serialise(input)),
    ]);
  } catch (error) {
    rethrow(error);
  }
  return { id };
}

export async function updateDiscount(actor: Actor, id: string, input: DiscountInput) {
  const [before] = await db.select().from(discounts).where(eq(discounts.id, id));
  if (!before) throw new HttpError(404, 'Discount not found');
  const was = serialise(toRule({ ...before, reserved: 0 }));
  const now = serialise(input);
  const changes = Object.fromEntries(
    (Object.keys(now) as (keyof typeof now)[]).flatMap((key) =>
      JSON.stringify(was[key]) === JSON.stringify(now[key]) ? [] : [[key, [was[key], now[key]]]]
    )
  );
  if (Object.keys(changes).length === 0) return;
  try {
    await db.batch([
      db
        .update(discounts)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(discounts.id, id)),
      event(actor, 'discount.update', id, changes),
    ]);
  } catch (error) {
    rethrow(error);
  }
}
