import { catalogueIsEmpty, insertSampleCatalogue } from '@/app/db/sample-catalogue';
import { HttpError, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { refreshShop } from '@/app/lib/studio/refresh';

/**
 * Loads the sample catalogue into an empty store, so a new owner sees the storefront filled
 * before adding their own products (sample products are never ordered, so they can be deleted).
 */
export const POST = route(async () => {
  const admin = await requireAdminWrite();
  if (!(await catalogueIsEmpty())) {
    throw new HttpError(409, 'The catalogue already has products', { code: 'NOT_EMPTY' });
  }
  const loaded = await insertSampleCatalogue(admin);
  refreshShop();
  return Response.json(loaded, { status: 201 });
});
