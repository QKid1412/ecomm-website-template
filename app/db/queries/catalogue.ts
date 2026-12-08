import { and, asc, desc, eq, exists, inArray, ne, type SQL } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';

import { db } from '@/app/db';
import {
  categories,
  productImages,
  products,
  productTags,
  productVariants,
  tags,
} from '@/app/db/schema';
import type { Category, Product, ProductStatus, ProductVariant } from '@/app/lib/types';
import { getProductImage, PLACEHOLDER_IMAGE } from '@/app/lib/utils';

/**
 * Catalogue reads. Rows are mapped to the app's Product/Category shapes here and nowhere else.
 * Storefront reads see active products and their active variants only.
 */

type ProductRow = typeof products.$inferSelect;
type CategoryRow = typeof categories.$inferSelect;

const ACTIVE = eq(products.status, 'active');

const toCategory = (row: CategoryRow): Category => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  description: row.description ?? '',
  image: row.image ?? '',
  seo_title: row.seoTitle,
  seo_description: row.seoDescription,
});

/** Adds each product's category, variants, images and tags in four queries, whatever the count. */
async function hydrate(rows: ProductRow[]): Promise<Product[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const categoryIds = [...new Set(rows.flatMap((row) => (row.categoryId ? [row.categoryId] : [])))];

  const [variantRows, imageRows, tagRows, categoryRows] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(and(inArray(productVariants.productId, ids), eq(productVariants.isActive, true)))
      .orderBy(productVariants.position, productVariants.createdAt),
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, ids))
      .orderBy(productImages.displayOrder),
    db
      .select({ productId: productTags.productId, tag: tags })
      .from(productTags)
      .innerJoin(tags, eq(productTags.tagId, tags.id))
      .where(inArray(productTags.productId, ids))
      .orderBy(tags.name),
    categoryIds.length
      ? db.select().from(categories).where(inArray(categories.id, categoryIds))
      : [],
  ]);
  const categoryById = new Map(categoryRows.map((row) => [row.id, toCategory(row)]));

  return rows.map((row) => {
    const variants: ProductVariant[] = variantRows
      .filter((variant) => variant.productId === row.id)
      .map((variant) => ({
        id: variant.id,
        option1: variant.option1Value,
        option2: variant.option2Value,
        sku: variant.sku,
        price: Number(variant.price),
        stock: variant.stock,
        is_active: variant.isActive,
      }));
    const active = variants.filter((variant) => variant.is_active);
    return {
      id: row.id,
      slug: row.slug,
      status: row.status as ProductStatus,
      name: row.name,
      description: row.description ?? '',
      seo_title: row.seoTitle,
      seo_description: row.seoDescription,
      options: [row.option1Name, row.option2Name].filter((name): name is string => Boolean(name)),
      variants,
      price: active.length ? Math.min(...active.map((variant) => variant.price)) : 0,
      stock: active.reduce((sum, variant) => sum + variant.stock, 0),
      imageUrl: row.imageUrl,
      is_featured: row.isFeatured ?? false,
      category_id: row.categoryId ?? undefined,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
      categories: row.categoryId ? categoryById.get(row.categoryId) : undefined,
      product_images: imageRows
        .filter((image) => image.productId === row.id)
        .map((image) => ({
          id: image.id,
          image_url: image.imageUrl,
          alt_text: image.altText,
          is_primary: image.isPrimary ?? false,
          display_order: image.displayOrder,
        })),
      product_tags: tagRows
        .filter((link) => link.productId === row.id)
        .map(({ tag }) => ({
          product_id: row.id,
          tag_id: tag.id,
          tags: { id: tag.id, name: tag.name, slug: tag.slug },
        })),
    };
  });
}

async function findProducts(where?: SQL, limit?: number, order = asc(products.name)) {
  const query = db.select().from(products).where(where).orderBy(order);
  return hydrate(limit ? await query.limit(limit) : await query);
}

/**
 * Collections a visitor can browse: those with at least one active product, in the studio's order.
 * An empty collection stays reachable by its link but is not listed anywhere.
 */
export async function getCategories(): Promise<Category[]> {
  const rows = await db
    .select()
    .from(categories)
    .where(
      exists(
        db
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.categoryId, categories.id), ACTIVE))
      )
    )
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows.map(toCategory);
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const [row] = await db.select().from(categories).where(eq(categories.slug, slug));
  return row ? toCategory(row) : null;
}

/** Active products, for listings: by name, or newest first. */
export function getProducts(
  options: { categoryId?: string; limit?: number; excludeId?: string; newest?: boolean } = {}
) {
  return findProducts(
    and(
      ACTIVE,
      options.categoryId ? eq(products.categoryId, options.categoryId) : undefined,
      options.excludeId ? ne(products.id, options.excludeId) : undefined
    ),
    options.limit,
    options.newest ? desc(products.createdAt) : undefined
  );
}

/** The subset of `ids` that are products a visitor may see (active or archived, never drafts). */
export async function visibleProductIds(ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(inArray(products.id, ids), ne(products.status, 'draft')));
  return new Set(rows.map((row) => row.id));
}

/** Variants that can be put in a bag: active variant of an active product. */
export async function purchasableVariants(variantIds: string[]) {
  if (variantIds.length === 0) return new Map<string, { productId: string; stock: number }>();
  const rows = await db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      stock: productVariants.stock,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      and(inArray(productVariants.id, variantIds), eq(productVariants.isActive, true), ACTIVE)
    );
  return new Map(rows.map((row) => [row.id, { productId: row.productId, stock: row.stock }]));
}

/** Any status: saved bags, wishlists and order history still need to show archived products. */
export function getProductsByIds(ids: string[]) {
  return ids.length ? findProducts(inArray(products.id, ids)) : Promise.resolve([]);
}

/** Active products among `ids`, in the order given (a hand-picked shelf). */
export async function getActiveProductsInOrder(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const found = await findProducts(and(ACTIVE, inArray(products.id, ids)));
  const byId = new Map(found.map((product) => [product.id, product]));
  return ids.map((id) => byId.get(id)).filter((product): product is Product => !!product);
}

/** Falls back to the newest products so the shelf is never empty. */
export async function getFeaturedProducts(limit = 4): Promise<Product[]> {
  const featured = await findProducts(
    and(ACTIVE, eq(products.isFeatured, true)),
    limit,
    desc(products.createdAt)
  );
  return featured.length ? featured : findProducts(ACTIVE, limit, desc(products.createdAt));
}

/** Any status; the page decides what a draft or archived product shows. */
export async function getProductBySlug(slug: string): Promise<Product | null> {
  const [product] = await findProducts(eq(products.slug, slug));
  return product ?? null;
}

/** The canonical slug for an old /products/<uuid> link, or null (drafts are never revealed). */
export async function getProductSlugById(id: string) {
  const [row] = await db
    .select({ slug: products.slug })
    .from(products)
    .where(and(eq(products.id, id), ne(products.status, 'draft')));
  return row?.slug ?? null;
}

export interface CollectionCover extends Category {
  cover: string;
  productCount: number;
}

/** Covers come from the collection's own product photography; `categories.image` is a last resort. */
export async function getCollectionsWithCovers(): Promise<CollectionCover[]> {
  const [allCategories, allProducts] = await Promise.all([getCategories(), getProducts()]);
  return allCategories.map((category) => {
    const owned = allProducts.filter((product) => product.category_id === category.id);
    return {
      ...category,
      cover: owned[0] ? getProductImage(owned[0]) : category.image || PLACEHOLDER_IMAGE,
      productCount: owned.length,
    };
  });
}

/** The data-cache tag on the shared catalogue read; studio changes clear it at once. */
export const CATALOGUE_TAG = 'catalogue';

/**
 * Collections and active products, from Next's data cache for up to five minutes. For JSON routes
 * (the catalogue API, the sitemap): unlike pages, their cached responses carry no path tags, so
 * this tag is what lets a studio change reach them immediately.
 */
export const getCachedCatalogue = unstable_cache(
  async () => {
    const [categories, products] = await Promise.all([getCategories(), getProducts()]);
    return { categories, products };
  },
  ['catalogue'],
  { tags: [CATALOGUE_TAG], revalidate: 300 }
);
