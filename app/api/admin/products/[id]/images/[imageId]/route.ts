import { removeProductImage, setProductImageAlt } from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { releaseImages } from '@/app/lib/studio/images';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

type Context = { params: Promise<{ id: string; imageId: string }> };

/** `{ alt }`: the image's description, up to 200 characters ('' clears it). */
export const PATCH = route(async (request: Request, { params }: Context) => {
  const admin = await requireAdminWrite();
  const { id, imageId } = await params;
  if (!isUuid(id) || !isUuid(imageId)) throw new HttpError(404, 'Image not found');
  const body = await readBody(request);
  const unknown = Object.keys(body).filter((key) => key !== 'alt');
  if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown.join(', ')}`);
  if (typeof body.alt !== 'string' || body.alt.trim().length > 200) {
    throw new HttpError(400, 'Up to 200 characters', { fields: { alt: 'Up to 200 characters' } });
  }
  await setProductImageAlt(admin, id, imageId, body.alt.trim());
  refreshShop();
  return Response.json({ ok: true });
});

/** Removes an image from the gallery; its file is deleted only if nothing else uses it. */
export const DELETE = route(
  async (_request: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) => {
    const admin = await requireAdminWrite();
    const { id, imageId } = await params;
    if (!isUuid(id) || !isUuid(imageId)) throw new HttpError(404, 'Image not found');
    releaseImages([await removeProductImage(admin, id, imageId)]);
    refreshShop();
    return Response.json({ ok: true });
  }
);
