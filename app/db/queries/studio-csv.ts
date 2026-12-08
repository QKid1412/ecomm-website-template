import { asc, eq, inArray } from 'drizzle-orm';

import { db } from '@/app/db';
import { categories, products, productVariants } from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';
import { toCents } from '@/app/lib/checkout/money';
import type { CsvProduct, ImportPlan } from '@/app/lib/studio/product-csv';
import type { ProductStatus } from '@/app/lib/types';

import { adjustStock, createProduct, updateProduct, type Actor } from './studio';

/** Products with their variants, in two queries: every product, or only those with these slugs. */
export async function listCsvProducts(slugs?: string[]): Promise<CsvProduct[]> {
  if (slugs && slugs.length === 0) return [];
  const rows = await db
    .select()
    .from(products)
    .where(slugs ? inArray(products.slug, slugs) : undefined)
    .orderBy(asc(products.name), asc(products.slug));
  if (rows.length === 0) return [];
  const variants = await db
    .select()
    .from(productVariants)
    .where(
      inArray(
        productVariants.productId,
        rows.map((row) => row.id)
      )
    )
    .orderBy(asc(productVariants.position), asc(productVariants.createdAt));
  const byProduct = new Map<string, typeof variants>();
  for (const variant of variants) {
    byProduct.set(variant.productId, [...(byProduct.get(variant.productId) ?? []), variant]);
  }
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status as ProductStatus,
    description: row.description ?? '',
    seoTitle: row.seoTitle ?? '',
    seoDescription: row.seoDescription ?? '',
    categoryId: row.categoryId,
    isFeatured: row.isFeatured ?? false,
    options: [row.option1Name, row.option2Name].filter((name): name is string => !!name),
    variants: (byProduct.get(row.id) ?? []).map((variant) => ({
      id: variant.id,
      option1: variant.option1Value,
      option2: variant.option2Value,
      sku: variant.sku,
      priceCents: toCents(variant.price),
      stock: variant.stock,
      isActive: variant.isActive,
    })),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** Collection ids by slug (for export) and by slug or lower-case name (for import). */
export async function csvCollections() {
  const rows = await db
    .select({ id: categories.id, slug: categories.slug, name: categories.name })
    .from(categories);
  const slugs = new Map(rows.map((row) => [row.id, row.slug]));
  const lookup = new Map<string, string>();
  for (const row of rows) lookup.set(row.name.toLowerCase(), row.id);
  for (const row of rows) lookup.set(row.slug, row.id); // a slug wins over another's name
  return { slugs, lookup };
}

export interface ImportResult {
  handle: string;
  action: 'created' | 'updated' | 'failed';
  productId?: string;
  error?: string;
}

/**
 * Applies a plan with no errors, product by product. Each product is written as the editor would
 * (one transaction, with its activity record, guarded against concurrent edits); stock moves by
 * logged adjustments to the planned level. A failure stops nothing else and is reported.
 */
export async function applyImport(actor: Actor, plan: ImportPlan): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (const planned of plan.products) {
    if (planned.action !== 'create' && planned.action !== 'update') continue;
    try {
      if (planned.action === 'create') {
        const created = await createProduct(actor, planned.input!);
        results.push({ handle: planned.handle, action: 'created', productId: created.id });
        continue;
      }
      await updateProduct(actor, planned.productId!, planned.input!);
      for (const target of planned.stock) {
        const [variant] = await db
          .select({ stock: productVariants.stock })
          .from(productVariants)
          .where(eq(productVariants.id, target.variantId));
        const delta = target.to - (variant?.stock ?? target.to);
        if (delta !== 0 && !(await adjustStock(actor, target.variantId, delta, 'CSV import'))) {
          throw new HttpError(409, 'Stock changed during the import; check it in Inventory');
        }
      }
      results.push({ handle: planned.handle, action: 'updated', productId: planned.productId });
    } catch (error) {
      const fields =
        error instanceof HttpError
          ? (error.extra?.fields as Record<string, string> | undefined)
          : undefined;
      const message =
        error instanceof HttpError
          ? [error.message, ...Object.values(fields ?? {})].join(': ')
          : 'Could not be saved';
      if (!(error instanceof HttpError))
        console.error(`CSV import of ${planned.handle} failed`, error);
      results.push({ handle: planned.handle, action: 'failed', error: message });
    }
  }
  return results;
}
