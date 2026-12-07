import {
  addCartItem,
  clearCart,
  getCart,
  mergeCartItems,
  removeCartItem,
  setCartItemQuantity,
} from '@/app/db/queries/account';
import { purchasableVariants } from '@/app/db/queries/catalogue';
import { HttpError, readBody, route, unwrap } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { parseCartLines } from '@/app/lib/checkout/payment';
import { rateLimit } from '@/app/lib/rate-limit';
import { isUuid } from '@/app/lib/validation';

/** Durable copy of a signed-in shopper's bag; guests keep only the local cart. */

export const GET = route(async () => {
  const user = await requireUser();
  return Response.json({ cart: await getCart(user.id) });
});

export const POST = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const body = await readBody(request);

  if (body.mode === 'merge') {
    // Sent on sign-in with the guest bag; lines that can no longer be bought are dropped.
    const lines =
      Array.isArray(body.items) && body.items.length ? unwrap(parseCartLines(body.items)) : [];
    const known = await purchasableVariants(lines.map((line) => line.variantId));
    await mergeCartItems(
      user.id,
      lines.flatMap((line) => {
        const variant = known.get(line.variantId);
        return variant ? [{ ...line, productId: variant.productId }] : [];
      })
    );
    return Response.json({ cart: await getCart(user.id) });
  }

  const variantId = body.variant_id;
  const quantity = Number(body.quantity ?? 1);
  if (!isUuid(variantId)) throw new HttpError(400, 'variant_id is required');
  if (!Number.isInteger(quantity)) throw new HttpError(400, 'quantity must be an integer');
  const variant = (await purchasableVariants([variantId])).get(variantId);
  if (!variant) throw new HttpError(404, 'This product is not available');

  // "set" writes an absolute quantity; otherwise it is added to the current line.
  const line = { productId: variant.productId, variantId };
  if (body.mode === 'set') await setCartItemQuantity(user.id, line, quantity);
  else await addCartItem(user.id, line, quantity);

  return Response.json({ cart: await getCart(user.id) });
});

export const DELETE = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const variantId = new URL(request.url).searchParams.get('variant_id');

  if (variantId) await removeCartItem(user.id, variantId);
  else await clearCart(user.id);

  return Response.json({ cart: await getCart(user.id) });
});
