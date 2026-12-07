import { setCategoryImage } from '@/app/db/queries/studio';
import { HttpError, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { receiveImage, recordStoredImage, releaseImages } from '@/app/lib/studio/images';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

type Context = { params: Promise<{ id: string }> };

async function categoryId(context: Context) {
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Collection not found');
  return id;
}

/** Multipart `file`: the collection's image (a fallback cover when it has no products). */
export const POST = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await categoryId(context);
  const { url, width, height } = await receiveImage(request, 'categories', id);
  const old = await recordStoredImage(url, () => setCategoryImage(admin, id, url));
  releaseImages([old]);
  refreshShop();
  return Response.json({ image: { url, width, height } }, { status: 201 });
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  releaseImages([await setCategoryImage(admin, await categoryId(context), null)]);
  refreshShop();
  return Response.json({ ok: true });
});
