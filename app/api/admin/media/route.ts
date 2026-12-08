import { deleteMedia } from '@/app/db/queries/studio-media';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { STORE_OWNER_ID } from '@/app/lib/images/storage';
import { receiveImage } from '@/app/lib/studio/images';

/**
 * Multipart `file`: an image for the store's settings (logo, favicon, share image, banners).
 * Returns its URL; it is used once the settings that name it are saved. Files never saved are
 * removed by the orphan sweep after a day.
 */
export const POST = route(async (request: Request) => {
  await requireAdminWrite();
  const { url, width, height } = await receiveImage(request, 'store', STORE_OWNER_ID, {
    minDimension: 32,
  });
  return Response.json({ image: { url, width, height } }, { status: 201 });
});

/** `{ url }`: deletes a stored image nothing uses (409 IN_USE otherwise). */
export const DELETE = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const body = await readBody(request);
  const keys = Object.keys(body);
  if (keys.length !== 1 || typeof body.url !== 'string' || body.url.length > 300) {
    throw new HttpError(400, 'Expected { url }');
  }
  await deleteMedia(admin, body.url);
  return Response.json({ ok: true });
});
