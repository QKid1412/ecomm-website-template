import { deleteCategory, updateCategory } from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseCategoryInput } from '@/app/lib/studio/category-input';
import { releaseImages } from '@/app/lib/studio/images';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

type Context = { params: Promise<{ id: string }> };

async function categoryId(context: Context) {
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Collection not found');
  return id;
}

export const PATCH = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await categoryId(context);
  const parsed = parseCategoryInput(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  await updateCategory(admin, id, parsed.value);
  refreshShop();
  return Response.json({ ok: true });
});

/** `?move_to=<collection id>` is required while the collection still has products. */
export const DELETE = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const id = await categoryId(context);
  const moveTo = new URL(request.url).searchParams.get('move_to');
  if (moveTo !== null && !isUuid(moveTo)) throw new HttpError(400, 'Unknown collection');
  releaseImages([await deleteCategory(admin, id, moveTo ?? undefined)]);
  refreshShop();
  return Response.json({ ok: true });
});
