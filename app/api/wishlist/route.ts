import { addToWishlist, getWishlist, removeFromWishlist } from '@/app/db/queries/account';
import { visibleProductIds } from '@/app/db/queries/catalogue';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';
import { isUuid } from '@/app/lib/validation';

export const GET = route(async () => {
  const user = await requireUser();
  return Response.json({ wishlist: await getWishlist(user.id) });
});

export const POST = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const { product_id: productId } = await readBody(request);
  if (!isUuid(productId)) throw new HttpError(400, 'product_id is required');
  if (!(await visibleProductIds([productId])).has(productId)) {
    throw new HttpError(404, 'Product not found');
  }

  await addToWishlist(user.id, productId);
  return Response.json({ wishlist: await getWishlist(user.id) }, { status: 201 });
});

export const DELETE = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const productId = new URL(request.url).searchParams.get('product_id');
  if (!productId || !isUuid(productId)) throw new HttpError(400, 'product_id is required');

  await removeFromWishlist(user.id, productId);
  return Response.json({ wishlist: await getWishlist(user.id) });
});
