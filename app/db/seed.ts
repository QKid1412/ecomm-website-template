import './env';

import { db } from './index';
import {
  categories,
  productImages,
  products,
  productTags,
  productVariants,
  roles,
  tags,
} from './schema';
import { seedCategories, seedProducts } from './seed-data';

/** Idempotent: inserts the sample catalogue and roles, never changes existing rows. */
async function main() {
  await db
    .insert(categories)
    .values(
      seedCategories.map(({ id, name, slug, description, image }) => ({
        id,
        name,
        slug,
        description,
        image,
      }))
    )
    .onConflictDoNothing();

  const allTags = [
    ...new Map(
      seedProducts.flatMap((p) => p.product_tags ?? []).map(({ tags: t }) => [t.id, t])
    ).values(),
  ];
  await db
    .insert(tags)
    .values(allTags.map(({ id, name, slug }) => ({ id, name, slug })))
    .onConflictDoNothing();

  await db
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
    .onConflictDoNothing();

  await db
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
    .onConflictDoNothing();

  await db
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
    .onConflictDoNothing();

  await db
    .insert(productTags)
    .values(
      seedProducts.flatMap((product) =>
        (product.product_tags ?? []).map(({ tags: t }) => ({ productId: product.id, tagId: t.id }))
      )
    )
    .onConflictDoNothing();

  await db
    .insert(roles)
    .values([
      { name: 'admin', description: 'Store administrator' },
      { name: 'member', description: 'Standard member' },
    ])
    .onConflictDoNothing();

  console.log(`Seeded ${seedCategories.length} collections, ${seedProducts.length} products.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  }
);
