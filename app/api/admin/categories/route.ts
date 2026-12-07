import { createCategory, reorderCategories } from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseCategoryInput } from '@/app/lib/studio/category-input';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

/** Creates a collection at the end of the storefront order. */
export const POST = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseCategoryInput(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  const category = await createCategory(admin, parsed.value);
  refreshShop();
  return Response.json({ category }, { status: 201 });
});

/** `{ order: [every collection id] }` — the storefront order. */
export const PUT = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const body = await readBody(request);
  if (Object.keys(body).some((key) => key !== 'order')) throw new HttpError(400, 'Unknown field');
  if (!Array.isArray(body.order) || !body.order.every(isUuid)) {
    throw new HttpError(400, 'order must list the collection ids');
  }
  await reorderCategories(admin, body.order);
  refreshShop();
  return Response.json({ ok: true });
});
