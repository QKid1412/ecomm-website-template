import { eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { products, productVariants } from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';

import { toCents } from './money';
import { MIN_CHARGE_CENTS, subtotalCents, type CartLine, type PricedLine } from './payment';

/**
 * Prices a cart from Neon. Each line must be an active variant of an active product with the stock
 * (stock <= 0 is sold out). Drafts, archived products and retired variants cannot be bought.
 */
export async function priceCartLines(lines: CartLine[]) {
  const rows = await db
    .select({
      id: productVariants.id,
      name: products.name,
      price: productVariants.price,
      stock: productVariants.stock,
      onSale: sql<boolean>`${productVariants.isActive} and ${products.status} = 'active'`,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      inArray(
        productVariants.id,
        lines.map((line) => line.variantId)
      )
    );
  const byId = new Map(rows.map((row) => [row.id, row]));

  const priced: PricedLine[] = lines.map((line) => {
    const variant = byId.get(line.variantId);
    if (!variant) throw new HttpError(400, 'A product in your bag is no longer available');
    // Named, so the shopper knows which line to remove.
    if (!variant.onSale) throw new HttpError(400, `${variant.name} is no longer available`);
    if (variant.stock <= 0) throw new HttpError(409, `${variant.name} is sold out`);
    if (line.quantity > variant.stock)
      throw new HttpError(409, `Only ${variant.stock} of ${variant.name} available`);
    return { ...line, unitCents: toCents(variant.price) };
  });

  const subtotal = subtotalCents(priced);
  if (subtotal < MIN_CHARGE_CENTS)
    throw new HttpError(400, 'Order total is below the minimum charge');
  return { lines: priced, subtotalCents: subtotal };
}
