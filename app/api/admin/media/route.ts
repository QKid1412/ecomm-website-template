import { route } from '@/app/lib/api';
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
