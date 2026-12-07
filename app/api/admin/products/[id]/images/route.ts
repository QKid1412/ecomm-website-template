import {
  addProductImage,
  arrangeProductImages,
  replaceProductImage,
} from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { receiveImage, recordStoredImage, releaseImages } from '@/app/lib/studio/images';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

type Context = { params: Promise<{ id: string }> };

async function productId(context: Context) {
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Product not found');
  return id;
}

/**
 * Multipart `file` (JPEG, PNG, WebP or AVIF, ≤ 4 MB): adds it to the gallery, or with field
 * `replace=<image id>` swaps that image's file in place. The old file is released afterwards.
 */
export const POST = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await productId(context);
  const { url, width, height, form } = await receiveImage(request, 'products', id);
  const replace = form.get('replace');

  if (typeof replace === 'string' && replace) {
    if (!isUuid(replace)) throw new HttpError(404, 'Image not found');
    const old = await recordStoredImage(url, () =>
      replaceProductImage(admin, id, replace, url, { width, height })
    );
    releaseImages([old]);
    refreshShop();
    return Response.json({ image: { id: replace, url, width, height } });
  }
  const imageId = await recordStoredImage(url, () =>
    addProductImage(admin, id, url, { width, height })
  );
  refreshShop();
  return Response.json({ image: { id: imageId, url, width, height } }, { status: 201 });
});

/** `{ order: [every image id], primary?: image id }` */
export const PATCH = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await productId(context);
  const body = await readBody(request);
  const unknown = Object.keys(body).filter((key) => key !== 'order' && key !== 'primary');
  if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown.join(', ')}`);
  if (!Array.isArray(body.order) || !body.order.every(isUuid)) {
    throw new HttpError(400, 'order must list the image ids');
  }
  if (body.primary !== undefined && !isUuid(body.primary))
    throw new HttpError(400, 'Unknown image');
  await arrangeProductImages(admin, id, body.order, body.primary as string | undefined);
  refreshShop();
  return Response.json({ ok: true });
});
