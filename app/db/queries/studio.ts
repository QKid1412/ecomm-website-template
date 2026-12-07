import { and, asc, desc, eq, like, or, sql, type SQL } from 'drizzle-orm';

import { db } from '@/app/db';
import {
  adminEvents,
  categories,
  orderItems,
  orders,
  productImages,
  products,
  productVariants,
} from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';
import { centsToDecimal, toCents } from '@/app/lib/checkout/money';
import { LOW_STOCK_THRESHOLD } from '@/app/lib/stock';
import type { CategoryInput } from '@/app/lib/studio/category-input';
import { STATUS_MOVES, type ProductInput } from '@/app/lib/studio/product-input';
import type { ProductStatus } from '@/app/lib/types';
import { PLACEHOLDER_IMAGE } from '@/app/lib/utils';
import { slugify } from '@/app/lib/variants';

/**
 * Studio reads and writes. Callers must have checked requireAdmin()/requireAdminPage().
 * Every write commits its admin_events row in the same transaction (one batch or one statement).
 */

export interface Actor {
  id: string;
  email: string | null;
}

/** An activity-log insert, to run in the same batch as the change it records. */
const recordEvent = (
  actor: Actor,
  action: string,
  entity: { type: string; id: string },
  changes: Record<string, unknown> = {},
  reason: string | null = null
) =>
  db.insert(adminEvents).values({
    actorId: actor.id,
    actorEmail: actor.email ?? '',
    action,
    entityType: entity.type,
    entityId: entity.id,
    changes,
    reason,
  });

/**
 * A batch statement that aborts the whole batch (division by zero, SQLSTATE 22012) unless the
 * product still has the version the editor loaded — the HTTP driver has no interactive
 * transactions, so this is how a stale edit is refused without writing anything.
 */
const versionGuard = (productId: string, version: string) =>
  db
    .select({
      ok: sql`1 / (case when date_trunc('milliseconds', ${products.updatedAt}) = ${version}::timestamptz then 1 else 0 end)`,
    })
    .from(products)
    .where(eq(products.id, productId));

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

/** Turns constraint failures into answers the editor can show beside the right field. */
function rethrowAsFieldError(error: unknown): never {
  const pg = pgError(error);
  const fields = (fields: Record<string, string>, status = 409) =>
    new HttpError(status, 'Some fields need attention', { fields });
  if (pg?.code === '22012') {
    throw new HttpError(409, 'This product was changed by someone else. Reload it and try again.', {
      code: 'STALE',
    });
  }
  if (pg?.code === '23505' && pg.constraint === 'products_slug_key') {
    throw fields({ slug: 'Another product already uses this URL' });
  }
  if (pg?.code === '23505' && pg.constraint === 'product_variants_sku_key') {
    throw fields({ variants: 'A SKU is already used by another product' });
  }
  if (pg?.code === '23505' && pg.constraint === 'product_variants_product_options_key') {
    throw fields({ variants: 'Two variants would have the same options' });
  }
  if (pg?.code === '23503') throw fields({ category_id: 'That collection no longer exists' }, 400);
  throw error;
}

/**
 * A slug for `name` not used by another product: the base, else base-2, base-3 … A concurrent
 * create can still take it first; the UNIQUE constraint then refuses the insert.
 */
export async function availableSlug(name: string) {
  const base = slugify(name);
  const taken = new Set(
    (
      await db
        .select({ slug: products.slug })
        .from(products)
        .where(or(eq(products.slug, base), like(products.slug, `${base}-%`)))
    ).map((row) => row.slug)
  );
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    if (!taken.has(`${base}-${suffix}`)) return `${base}-${suffix}`;
  }
}

/* Reads ------------------------------------------------------------------------------------- */

export const PRODUCT_SORTS = ['name', 'price', 'stock', 'updated'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface ProductListQuery {
  q?: string;
  categoryId?: string;
  status?: ProductStatus;
  stock?: 'low' | 'out';
  sort: ProductSort;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

/** One page of the catalogue, filtered and sorted in the database. */
export async function listStudioProducts(query: ProductListQuery) {
  const variantTotals = sql`(
    select product_id,
      min(price) filter (where is_active) as min_price,
      max(price) filter (where is_active) as max_price,
      coalesce(sum(stock) filter (where is_active), 0)::int as stock,
      count(*)::int as variant_count,
      count(*) filter (where is_active and stock = 0)::int as out_count,
      count(*) filter (where is_active and stock between 1 and ${LOW_STOCK_THRESHOLD})::int as low_count,
      string_agg(sku, ' ') as skus
    from ${productVariants} group by product_id
  ) v`;

  const conditions: SQL[] = [];
  if (query.q) {
    const pattern = `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(sql`(p.name ilike ${pattern} or v.skus ilike ${pattern})`);
  }
  if (query.categoryId) conditions.push(sql`p.category_id = ${query.categoryId}`);
  if (query.status) conditions.push(sql`p.status = ${query.status}`);
  if (query.stock === 'low') conditions.push(sql`v.low_count > 0`);
  if (query.stock === 'out') conditions.push(sql`v.out_count > 0`);
  const where = conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;

  const order = {
    name: sql`lower(p.name)`,
    price: sql`v.min_price`,
    stock: sql`v.stock`,
    updated: sql`p.updated_at`,
  }[query.sort];
  const direction = query.dir === 'desc' ? sql`desc nulls last` : sql`asc nulls last`;

  const [{ rows }, { rows: totals }] = await Promise.all([
    db.execute<{
      id: string;
      name: string;
      slug: string;
      status: ProductStatus;
      imageurl: string;
      updated_at: string;
      category: string | null;
      min_price: string | null;
      max_price: string | null;
      stock: number | null;
      variant_count: number | null;
      out_count: number | null;
      low_count: number | null;
      skus: string | null;
    }>(sql`
      select p.id, p.name, p.slug, p.status, p.imageurl, p.updated_at, c.name as category,
        v.min_price, v.max_price, v.stock, v.variant_count, v.out_count, v.low_count, v.skus
      from ${products} p
      left join ${categories} c on c.id = p.category_id
      left join ${variantTotals} on v.product_id = p.id
      ${where}
      order by ${order} ${direction}, p.id
      limit ${query.pageSize} offset ${(query.page - 1) * query.pageSize}`),
    db.execute<{ total: number }>(sql`
      select count(*)::int as total from ${products} p
      left join ${variantTotals} on v.product_id = p.id
      ${where}`),
  ]);

  return {
    total: totals[0]?.total ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status,
      image: row.imageurl || PLACEHOLDER_IMAGE,
      category: row.category,
      minPrice: row.min_price === null ? null : Number(row.min_price),
      maxPrice: row.max_price === null ? null : Number(row.max_price),
      stock: row.stock ?? 0,
      variantCount: row.variant_count ?? 0,
      outCount: row.out_count ?? 0,
      lowCount: row.low_count ?? 0,
      skus: row.skus,
      updatedAt: new Date(row.updated_at).toISOString(),
    })),
  };
}

export type StudioProductRow = Awaited<ReturnType<typeof listStudioProducts>>['items'][number];

export async function getStudioCategories() {
  return db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

/** Everything the editor needs, including inactive variants; null if there is no such product. */
export async function getStudioProduct(id: string) {
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) return null;
  const [variants, images, [ordered]] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id))
      .orderBy(productVariants.position, productVariants.createdAt),
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, id))
      .orderBy(productImages.displayOrder),
    db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, id)).limit(1),
  ]);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    status: product.status as ProductStatus,
    description: product.description ?? '',
    seoTitle: product.seoTitle ?? '',
    seoDescription: product.seoDescription ?? '',
    categoryId: product.categoryId,
    isFeatured: product.isFeatured ?? false,
    options: [product.option1Name, product.option2Name].filter((name): name is string => !!name),
    imageUrl: product.imageUrl,
    images: images.map((image) => ({
      id: image.id,
      url: image.imageUrl,
      isPrimary: !!image.isPrimary,
    })),
    variants: variants.map((variant) => ({
      id: variant.id,
      option1: variant.option1Value,
      option2: variant.option2Value,
      sku: variant.sku,
      price: variant.price,
      stock: variant.stock,
      isActive: variant.isActive,
    })),
    hasOrders: Boolean(ordered),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export type StudioProduct = NonNullable<Awaited<ReturnType<typeof getStudioProduct>>>;

/** The overview's figures. Definitions are spelled out on the page that shows them. */
export async function getStudioOverview() {
  const [[orderCounts], [catalogue], recentOrders, recentEvents] = await Promise.all([
    db
      .select({
        awaiting: sql<number>`count(*) filter (where ${orders.status} = 'processing')::int`,
        shipped: sql<number>`count(*) filter (where ${orders.status} = 'shipped')::int`,
        delivered: sql<number>`count(*) filter (where ${orders.status} = 'delivered')::int`,
        kept: sql<number>`count(*) filter (where ${orders.status} in ('processing', 'shipped', 'delivered'))::int`,
        revenue: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.status} in ('processing', 'shipped', 'delivered')), 0)`,
      })
      .from(orders),
    db
      .execute<{
        active: number;
        draft: number;
        archived: number;
        low: number;
        out: number;
      }>(
        sql`
      select
        (select count(*) from ${products} where status = 'active')::int as active,
        (select count(*) from ${products} where status = 'draft')::int as draft,
        (select count(*) from ${products} where status = 'archived')::int as archived,
        (select count(*) from ${productVariants} v join ${products} p on p.id = v.product_id
          where p.status = 'active' and v.is_active and v.stock between 1 and ${LOW_STOCK_THRESHOLD})::int as low,
        (select count(*) from ${productVariants} v join ${products} p on p.id = v.product_id
          where p.status = 'active' and v.is_active and v.stock = 0)::int as out`
      )
      .then((result) => result.rows),
    db
      .select({
        id: orders.id,
        createdAt: orders.createdAt,
        customer: orders.customerName,
        total: orders.total,
        status: orders.status,
      })
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(6),
    getRecentEvents(8),
  ]);
  return {
    orders: { ...orderCounts, revenue: Number(orderCounts.revenue) },
    catalogue,
    recentOrders: recentOrders.map((order) => ({ ...order, total: Number(order.total) })),
    recentEvents,
  };
}

/** Newest activity, optionally for one entity (a product's history includes its variants). */
export async function getRecentEvents(limit: number, entity?: { type: string; id: string }) {
  const where = entity
    ? or(
        and(eq(adminEvents.entityType, entity.type), eq(adminEvents.entityId, entity.id)),
        sql`${adminEvents.changes}->>'product_id' = ${entity.id}`
      )
    : undefined;
  const rows = await db
    .select()
    .from(adminEvents)
    .where(where)
    .orderBy(desc(adminEvents.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    actor: row.actorEmail,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    changes: row.changes,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));
}

/* Writes ------------------------------------------------------------------------------------ */

const productValues = (input: ProductInput) => ({
  name: input.name,
  status: input.status,
  description: input.description,
  seoTitle: input.seoTitle,
  seoDescription: input.seoDescription,
  categoryId: input.categoryId,
  isFeatured: input.isFeatured,
  option1Name: input.options[0] ?? null,
  option2Name: input.options[1] ?? null,
});

const variantValues = (variant: ProductInput['variants'][number]) => ({
  option1Value: variant.option1,
  option2Value: variant.option2,
  sku: variant.sku,
  price: centsToDecimal(variant.priceCents),
  isActive: variant.isActive,
  position: variant.position,
});

export async function createProduct(actor: Actor, input: ProductInput) {
  const id = crypto.randomUUID();
  const slug = input.slug ?? (await availableSlug(input.name));
  const variants = input.variants.map((variant) => ({
    id: crypto.randomUUID(),
    productId: id,
    ...variantValues(variant),
    stock: variant.stock ?? 0,
  }));
  try {
    await db.batch([
      db
        .insert(products)
        .values({ id, slug, imageUrl: PLACEHOLDER_IMAGE, ...productValues(input) }),
      db.insert(productVariants).values(variants),
      recordEvent(
        actor,
        'product.create',
        { type: 'product', id },
        {
          name: input.name,
          slug,
          status: input.status,
          variants: variants.map((variant) => ({
            id: variant.id,
            options: [variant.option1Value, variant.option2Value].filter(Boolean),
            price: variant.price,
            stock: variant.stock,
          })),
        }
      ),
    ]);
  } catch (error) {
    rethrowAsFieldError(error);
  }
  return { id, slug };
}

/** The activity name for moving a product into each status. */
const STATUS_ACTIONS: Record<ProductStatus, string> = {
  draft: 'product.update',
  active: 'product.publish',
  archived: 'product.archive',
};

/** Field-by-field before/after, only for what changed. */
function changed<T extends Record<string, unknown>>(before: T, after: T) {
  return Object.fromEntries(
    Object.keys(after).flatMap((key) =>
      JSON.stringify(before[key]) === JSON.stringify(after[key])
        ? []
        : [[key, [before[key], after[key]]]]
    )
  );
}

export async function updateProduct(actor: Actor, id: string, input: ProductInput) {
  const before = await getStudioProduct(id);
  if (!before) throw new HttpError(404, 'Product not found');

  if (!STATUS_MOVES[before.status].includes(input.status)) {
    throw new HttpError(409, 'Some fields need attention', {
      fields: { status: 'A published product cannot go back to draft' },
    });
  }
  const slug = input.slug ?? before.slug;
  if (slug !== before.slug && before.status !== 'draft') {
    throw new HttpError(409, 'Some fields need attention', {
      fields: { slug: 'The URL is locked once a product has been published' },
    });
  }

  const existing = new Map(before.variants.map((variant) => [variant.id, variant]));
  const sent = new Set(input.variants.flatMap((variant) => (variant.id ? [variant.id] : [])));
  if (input.variants.some((variant) => variant.id && !existing.has(variant.id))) {
    throw new HttpError(400, 'A variant does not belong to this product');
  }
  if (before.variants.some((variant) => !sent.has(variant.id))) {
    throw new HttpError(
      400,
      'Every existing variant must be sent; retire one by making it inactive'
    );
  }

  const productAfter = { ...productValues(input), slug };
  const productBefore = {
    name: before.name,
    status: before.status,
    description: before.description,
    seoTitle: before.seoTitle || null,
    seoDescription: before.seoDescription || null,
    categoryId: before.categoryId,
    isFeatured: before.isFeatured,
    option1Name: before.options[0] ?? null,
    option2Name: before.options[1] ?? null,
    slug: before.slug,
  };

  const added = input.variants
    .filter((variant) => !variant.id)
    .map((variant) => ({
      id: crypto.randomUUID(),
      productId: id,
      ...variantValues(variant),
      stock: variant.stock ?? 0,
    }));
  const updates = input.variants.flatMap((variant) => {
    if (!variant.id) return [];
    const old = existing.get(variant.id)!;
    const diff = changed(
      {
        option1Value: old.option1,
        option2Value: old.option2,
        sku: old.sku,
        price: centsToDecimal(toCents(old.price)),
        isActive: old.isActive,
        position: before.variants.findIndex((v) => v.id === old.id),
      },
      variantValues(variant)
    );
    return Object.keys(diff).length
      ? [{ id: variant.id, values: variantValues(variant), diff }]
      : [];
  });

  const changes = {
    ...changed(productBefore, productAfter),
    ...(updates.length
      ? { variants: Object.fromEntries(updates.map((update) => [update.id, update.diff])) }
      : {}),
    ...(added.length
      ? {
          added_variants: added.map((variant) => ({
            id: variant.id,
            options: [variant.option1Value, variant.option2Value].filter(Boolean),
            price: variant.price,
            stock: variant.stock,
          })),
        }
      : {}),
  };
  if (Object.keys(changes).length === 0) return { id, slug, changed: false };

  const now = new Date();
  try {
    await db.batch([
      versionGuard(id, input.version!),
      db
        .update(products)
        .set({ ...productAfter, updatedAt: now })
        .where(eq(products.id, id)),
      ...updates.map((update) =>
        db
          .update(productVariants)
          .set({ ...update.values, updatedAt: now })
          .where(and(eq(productVariants.id, update.id), eq(productVariants.productId, id)))
      ),
      ...(added.length ? [db.insert(productVariants).values(added)] : []),
      recordEvent(
        actor,
        before.status === input.status ? 'product.update' : STATUS_ACTIONS[input.status],
        { type: 'product', id },
        changes
      ),
    ]);
  } catch (error) {
    rethrowAsFieldError(error);
  }
  return { id, slug, changed: true };
}

/**
 * Only a product that was never ordered can be deleted; anything else is archived instead.
 * Returns its image URLs, for storage cleanup once the delete has committed.
 */
export async function deleteProduct(actor: Actor, id: string) {
  const before = await getStudioProduct(id);
  if (!before) throw new HttpError(404, 'Product not found');
  if (before.hasOrders) {
    throw new HttpError(409, 'This product has been ordered, so it is kept; archive it instead', {
      code: 'HAS_ORDERS',
    });
  }
  try {
    await db.batch([
      recordEvent(
        actor,
        'product.delete',
        { type: 'product', id },
        {
          name: before.name,
          slug: before.slug,
          status: before.status,
        }
      ),
      db.delete(products).where(eq(products.id, id)),
    ]);
  } catch (error) {
    // An order placed since the check above: order_items RESTRICT refuses the delete.
    if (pgError(error)?.code === '23503') {
      throw new HttpError(409, 'This product has been ordered, so it is kept; archive it instead', {
        code: 'HAS_ORDERS',
      });
    }
    throw error;
  }
  return [...before.images.map((image) => image.url), before.imageUrl];
}

/**
 * Adds or removes stock in one statement that also writes the activity record — so there is never
 * a change without its record, and removing more than is there changes nothing. Returns null if
 * the variant does not exist or has too little stock.
 */
export async function adjustStock(
  actor: Actor,
  variantId: string,
  delta: number,
  reason: string
): Promise<{ productId: string; stock: number } | null> {
  const action = delta > 0 ? 'inventory.add' : 'inventory.remove';
  const { rows } = await db.execute<{ product_id: string; stock: number }>(sql`
    with moved as (
      update ${productVariants}
      set stock = stock + ${delta}, updated_at = now()
      where id = ${variantId} and stock + ${delta} >= 0
      returning id, product_id, stock
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes, reason)
      select ${actor.id}, ${actor.email ?? ''}, ${action}, 'variant', moved.id,
        jsonb_build_object(
          'product_id', moved.product_id,
          'stock', jsonb_build_array(moved.stock - ${delta}, moved.stock)
        ),
        ${reason}
      from moved
      returning id
    )
    select product_id, stock from moved`);
  return rows[0] ? { productId: rows[0].product_id, stock: Number(rows[0].stock) } : null;
}

export async function getVariantStock(variantId: string) {
  const [row] = await db
    .select({ stock: productVariants.stock })
    .from(productVariants)
    .where(eq(productVariants.id, variantId));
  return row?.stock ?? null;
}

/* Images -------------------------------------------------------------------------------------- */

/**
 * Appended to every batch that changes a product's images, so the product is never left
 * inconsistent: if no image is primary the first in order becomes primary, and products.imageurl
 * (the compatibility field the shop reads) is set to the primary image or the placeholder.
 */
const syncMainImage = (productId: string) =>
  [
    db
      .update(productImages)
      .set({ isPrimary: true })
      .where(
        and(
          eq(productImages.productId, productId),
          sql`${productImages.id} = (select id from ${productImages} where product_id = ${productId} order by display_order, id limit 1)`,
          sql`not exists (select 1 from ${productImages} where product_id = ${productId} and is_primary)`
        )
      ),
    db
      .update(products)
      .set({
        imageUrl: sql`coalesce((select image_url from ${productImages} where product_id = ${productId} and is_primary), ${PLACEHOLDER_IMAGE})`,
      })
      .where(eq(products.id, productId)),
  ] as const;

async function productImageRows(productId: string) {
  return db
    .select({
      id: productImages.id,
      url: productImages.imageUrl,
      isPrimary: productImages.isPrimary,
    })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(productImages.displayOrder, productImages.id);
}

async function requireProduct(productId: string) {
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId));
  if (!row) throw new HttpError(404, 'Product not found');
}

/** Adds an image at the end of the product's gallery (primary if it is the first). */
export async function addProductImage(
  actor: Actor,
  productId: string,
  url: string,
  size: { width: number; height: number }
) {
  await requireProduct(productId);
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(productImages).values({
      id,
      productId,
      imageUrl: url,
      isPrimary: false,
      displayOrder: sql`(select coalesce(max(display_order), 0) + 1 from ${productImages} where product_id = ${productId})`,
    }),
    ...syncMainImage(productId),
    recordEvent(actor, 'image.add', { type: 'product', id: productId }, { image_id: id, ...size }),
  ]);
  return id;
}

/** Swaps one image's file, keeping its place and primary flag. Returns the old file's URL. */
export async function replaceProductImage(
  actor: Actor,
  productId: string,
  imageId: string,
  url: string,
  size: { width: number; height: number }
) {
  const old = (await productImageRows(productId)).find((image) => image.id === imageId);
  if (!old) throw new HttpError(404, 'Image not found');
  await db.batch([
    db
      .update(productImages)
      .set({ imageUrl: url })
      .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId))),
    ...syncMainImage(productId),
    recordEvent(
      actor,
      'image.replace',
      { type: 'product', id: productId },
      {
        image_id: imageId,
        ...size,
      }
    ),
  ]);
  return old.url;
}

/** Sets the gallery order (every image, once) and optionally the primary image. */
export async function arrangeProductImages(
  actor: Actor,
  productId: string,
  order: string[],
  primary?: string
) {
  const current = await productImageRows(productId);
  const ids = new Set(current.map((image) => image.id));
  if (
    order.length !== ids.size ||
    new Set(order).size !== order.length ||
    order.some((id) => !ids.has(id))
  ) {
    throw new HttpError(400, 'The order must list every image of this product exactly once');
  }
  if (primary !== undefined && !ids.has(primary)) throw new HttpError(400, 'Unknown image');

  await db.batch([
    recordEvent(
      actor,
      'image.arrange',
      { type: 'product', id: productId },
      {
        order,
        ...(primary ? { primary } : {}),
      }
    ),
    ...order.map((id, index) =>
      db
        .update(productImages)
        .set({ displayOrder: index + 1 })
        .where(and(eq(productImages.id, id), eq(productImages.productId, productId)))
    ),
    ...(primary
      ? [
          // Clear first: at most one primary per product is a unique index.
          db
            .update(productImages)
            .set({ isPrimary: false })
            .where(and(eq(productImages.productId, productId), eq(productImages.isPrimary, true))),
          db
            .update(productImages)
            .set({ isPrimary: true })
            .where(and(eq(productImages.id, primary), eq(productImages.productId, productId))),
        ]
      : []),
    ...syncMainImage(productId),
  ]);
}

/** Removes an image (the next becomes primary if needed). Returns the removed file's URL. */
export async function removeProductImage(actor: Actor, productId: string, imageId: string) {
  const image = (await productImageRows(productId)).find((row) => row.id === imageId);
  if (!image) throw new HttpError(404, 'Image not found');
  await db.batch([
    db
      .delete(productImages)
      .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId))),
    ...syncMainImage(productId),
    recordEvent(
      actor,
      'image.remove',
      { type: 'product', id: productId },
      {
        image_id: imageId,
        was_primary: Boolean(image.isPrimary),
      }
    ),
  ]);
  return image.url;
}

/** Of `urls`, those still referenced by any product image, product or collection. */
export async function referencedImageUrls(urls: string[]) {
  if (urls.length === 0) return new Set<string>();
  const { rows } = await db.execute<{ url: string }>(sql`
    select image_url as url from ${productImages} where image_url = any(${urls})
    union select imageurl from ${products} where imageurl = any(${urls})
    union select image from ${categories} where image = any(${urls})`);
  return new Set(rows.map((row) => row.url));
}

/* Collections --------------------------------------------------------------------------------- */

export async function listStudioCategories() {
  const { rows } = await db.execute<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    image: string | null;
    products: number;
    active: number;
  }>(sql`
    select c.id, c.name, c.slug, c.description, c.image,
      count(p.id)::int as products,
      count(p.id) filter (where p.status = 'active')::int as active
    from ${categories} c left join ${products} p on p.category_id = c.id
    group by c.id
    order by c.sort_order, c.name`);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    image: row.image,
    products: row.products,
    active: row.active,
  }));
}

export type StudioCategory = Awaited<ReturnType<typeof listStudioCategories>>[number];

async function availableCategorySlug(name: string) {
  const base = slugify(name);
  const taken = new Set(
    (
      await db
        .select({ slug: categories.slug })
        .from(categories)
        .where(or(eq(categories.slug, base), like(categories.slug, `${base}-%`)))
    ).map((row) => row.slug)
  );
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    if (!taken.has(`${base}-${suffix}`)) return `${base}-${suffix}`;
  }
}

function rethrowCategoryError(error: unknown): never {
  if (pgError(error)?.code === '23505') {
    throw new HttpError(409, 'Some fields need attention', {
      fields: { slug: 'Another collection already uses this URL' },
    });
  }
  throw error;
}

export async function createCategory(actor: Actor, input: CategoryInput) {
  const id = crypto.randomUUID();
  const slug = input.slug ?? (await availableCategorySlug(input.name));
  try {
    await db.batch([
      db.insert(categories).values({
        id,
        name: input.name,
        slug,
        description: input.description || null,
        sortOrder: sql`(select coalesce(max(sort_order), 0) + 1 from ${categories})`,
      }),
      recordEvent(actor, 'category.create', { type: 'category', id }, { name: input.name, slug }),
    ]);
  } catch (error) {
    rethrowCategoryError(error);
  }
  return { id, slug };
}

/**
 * Renames or re-describes a collection. Its URL can change only while none of its products is on
 * sale, so live links never break.
 */
export async function updateCategory(actor: Actor, id: string, input: CategoryInput) {
  const before = (await listStudioCategories()).find((category) => category.id === id);
  if (!before) throw new HttpError(404, 'Collection not found');
  const slug = input.slug ?? before.slug;
  if (slug !== before.slug && before.active > 0) {
    throw new HttpError(409, 'Some fields need attention', {
      fields: { slug: 'Locked while products in this collection are on sale' },
    });
  }
  const changes = changed(
    { name: before.name, slug: before.slug, description: before.description },
    { name: input.name, slug, description: input.description }
  );
  if (Object.keys(changes).length === 0) return;
  try {
    await db.batch([
      db
        .update(categories)
        .set({
          name: input.name,
          slug,
          description: input.description || null,
          updatedAt: new Date(),
        })
        .where(eq(categories.id, id)),
      recordEvent(actor, 'category.update', { type: 'category', id }, changes),
    ]);
  } catch (error) {
    rethrowCategoryError(error);
  }
}

/** Sets the storefront order; `ids` must list every collection exactly once. */
export async function reorderCategories(actor: Actor, ids: string[]) {
  const known = new Set(
    (await db.select({ id: categories.id }).from(categories)).map((row) => row.id)
  );
  if (
    ids.length !== known.size ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !known.has(id))
  ) {
    throw new HttpError(400, 'The order must list every collection exactly once');
  }
  await db.batch([
    recordEvent(actor, 'category.reorder', { type: 'category', id: ids[0] }, { order: ids }),
    ...ids.map((id, index) =>
      db
        .update(categories)
        .set({ sortOrder: index + 1 })
        .where(eq(categories.id, id))
    ),
  ]);
}

/**
 * Deletes a collection. If it still has products, `moveTo` must name another collection: they are
 * moved there in the same transaction, so no product is ever left pointing at nothing.
 * Returns the collection's image URL, for storage cleanup.
 */
export async function deleteCategory(actor: Actor, id: string, moveTo?: string) {
  const all = await listStudioCategories();
  const category = all.find((row) => row.id === id);
  if (!category) throw new HttpError(404, 'Collection not found');
  if (category.products > 0) {
    if (!moveTo) {
      throw new HttpError(
        409,
        `${category.products} products are in this collection; move them first`,
        { code: 'HAS_PRODUCTS', products: category.products }
      );
    }
    if (moveTo === id || !all.some((row) => row.id === moveTo)) {
      throw new HttpError(400, 'Choose another existing collection for its products');
    }
  }
  await db.batch([
    recordEvent(
      actor,
      'category.delete',
      { type: 'category', id },
      {
        name: category.name,
        slug: category.slug,
        ...(category.products > 0 ? { moved_products_to: moveTo, moved: category.products } : {}),
      }
    ),
    ...(category.products > 0
      ? [db.update(products).set({ categoryId: moveTo! }).where(eq(products.categoryId, id))]
      : []),
    db.delete(categories).where(eq(categories.id, id)),
  ]);
  return category.image;
}

/** Sets or clears a collection's image. Returns the previous URL, for storage cleanup. */
export async function setCategoryImage(actor: Actor, id: string, url: string | null) {
  const [before] = await db
    .select({ image: categories.image })
    .from(categories)
    .where(eq(categories.id, id));
  if (!before) throw new HttpError(404, 'Collection not found');
  await db.batch([
    db.update(categories).set({ image: url, updatedAt: new Date() }).where(eq(categories.id, id)),
    recordEvent(actor, url ? 'category.image' : 'category.image_remove', { type: 'category', id }),
  ]);
  return before.image;
}
