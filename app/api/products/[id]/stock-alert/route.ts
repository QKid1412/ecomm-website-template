import { hasStockAlert, setStockAlert } from '@/app/db/queries/account';
import { purchasableVariants } from '@/app/db/queries/catalogue';
import { HttpError, route } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';
import { isUuid } from '@/app/lib/validation';

type Context = { params: Promise<{ id: string }> };

/** `?variant=<id>`: an active variant of this product, which is on sale. */
async function line(request: Request, context: Context) {
  const { id } = await context.params;
  const variantId = new URL(request.url).searchParams.get('variant');
  const variant = isUuid(variantId)
    ? (await purchasableVariants([variantId])).get(variantId)
    : null;
  if (!variant || variant.productId !== id) throw new HttpError(404, 'Product not found');
  return { productId: id, variantId: variantId as string };
}

/** `{ subscribed }`: whether the signed-in customer is waiting for this variant. */
export const GET = route(async (request: Request, context: Context) => {
  const user = await requireUser();
  const { variantId } = await line(request, context);
  return Response.json({ subscribed: await hasStockAlert(user.id, variantId) });
});

const toggle = (on: boolean) =>
  route(async (request: Request, context: Context) => {
    const user = await requireUser();
    await rateLimit('accountWrite', user.id);
    await setStockAlert(user.id, await line(request, context), on);
    return Response.json({ subscribed: on });
  });

export const POST = toggle(true);
export const DELETE = toggle(false);
