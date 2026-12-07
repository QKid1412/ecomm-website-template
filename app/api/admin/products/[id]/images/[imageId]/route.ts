import { removeProductImage } from '@/app/db/queries/studio';
import { HttpError, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { releaseImages } from '@/app/lib/studio/images';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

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
