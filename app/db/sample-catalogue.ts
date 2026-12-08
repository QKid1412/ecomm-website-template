import { sql } from 'drizzle-orm';

import { db } from './index';
import {
  adminEvents,
  categories,
  productImages,
  products,
  productTags,
  productVariants,
  roles,
  tags,
} from './schema';
import { seedCategories, seedProducts } from './seed-data';

/**
 * The sample catalogue (three collections, a handful of home goods with artwork in
 * public/sample), for `npm run db:seed` and the studio's "Load sample catalogue". Idempotent:
 * fixed ids, and existing rows are never changed. One batch, so it is all or nothing.
 */
export async function insertSampleCatalogue(actor?: { id: string; email: string | null }) {
  const allTags = [
    ...new Map(
      seedProducts.flatMap((p) => p.product_tags ?? []).map(({ tags: t }) => [t.id, t])
    ).values(),
  ];
  await db.batch([
    db
      .insert(roles)
      .values([
        { name: 'admin', description: 'Store administrator' },
        { name: 'member', description: 'Standard member' },
      ])
      .onConflictDoNothing(),
    db
      .insert(categories)
      .values(
        seedCategories.map(({ id, name, slug, description, image }, sortOrder) => ({
          id,
          name,
          slug,
          description,
          image,
          sortOrder,
        }))
      )
      .onConflictDoNothing(),
    db
      .insert(tags)
      .values(allTags.map(({ id, name, slug }) => ({ id, name, slug })))
      .onConflictDoNothing(),
    db
      .insert(products)
      .values(
        seedProducts.map((product) => ({
          id: product.id,
          name: product.name,
          slug: product.slug,
          status: product.status,
          description: product.description,
          imageUrl: product.imageUrl,
          categoryId: product.category_id ?? null,
          isFeatured: product.is_featured,
          option1Name: product.options[0] ?? null,
          option2Name: product.options[1] ?? null,
        }))
      )
      .onConflictDoNothing(),
    db
      .insert(productVariants)
      .values(
        seedProducts.flatMap((product) =>
          product.variants.map((variant, position) => ({
            id: variant.id,
            productId: product.id,
            option1Value: variant.option1,
            option2Value: variant.option2,
            sku: variant.sku,
            price: variant.price.toFixed(2),
            stock: variant.stock,
            position,
          }))
        )
      )
      .onConflictDoNothing(),
    db
      .insert(productImages)
      .values(
        seedProducts.flatMap((product) =>
          (product.product_images ?? []).map((image) => ({
            id: image.id,
            productId: product.id,
            imageUrl: image.image_url,
            isPrimary: image.is_primary,
            displayOrder: image.display_order,
          }))
        )
      )
      .onConflictDoNothing(),
    db
      .insert(productTags)
      .values(
        seedProducts.flatMap((product) =>
          (product.product_tags ?? []).map(({ tags: t }) => ({
            productId: product.id,
            tagId: t.id,
          }))
        )
      )
      .onConflictDoNothing(),
    ...(actor
      ? [
          db.insert(adminEvents).values({
            actorId: actor.id,
            actorEmail: actor.email ?? '',
            action: 'catalogue.sample',
            entityType: 'catalogue',
            entityId: '00000000-0000-4000-8000-000000000000',
            changes: {
              name: `${seedProducts.length} sample products in ${seedCategories.length} collections`,
            },
          }),
        ]
      : []),
  ]);
  return { collections: seedCategories.length, products: seedProducts.length };
}

/** Whether the store has any product at all (the sample catalogue is for an empty store). */
export async function catalogueIsEmpty() {
  const { rows } = await db.execute<{ found: boolean }>(
    sql`select exists (select 1 from ${products}) as found`
  );
  return !rows[0]?.found;
}
