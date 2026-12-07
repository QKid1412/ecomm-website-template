import { deleteProduct, updateProduct } from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { releaseImages } from '@/app/lib/studio/images';
import { parseProductInput } from '@/app/lib/studio/product-input';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

type Context = { params: Promise<{ id: string }> };

async function productId(context: Context) {
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Product not found');
  return id;
}

/**
 * The whole product as edited: product fields and every variant (stock excepted — it changes only
 * through stock adjustments). `updated_at` must match, so two editors cannot overwrite each other.
 */
export const PATCH = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await productId(context);
  const parsed = parseProductInput(await readBody(request), 'update');
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  const product = await updateProduct(admin, id, parsed.value);
  refreshShop();
  return Response.json({ product });
});

/** Deletes a product that was never ordered; an ordered product answers 409 HAS_ORDERS (archive it). */
export const DELETE = route(async (_request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  releaseImages(await deleteProduct(admin, await productId(context)));
  refreshShop();
  return Response.json({ ok: true });
});
