import { createProduct } from '@/app/db/queries/studio';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseProductInput } from '@/app/lib/studio/product-input';
import { refreshShop } from '@/app/lib/studio/refresh';

/** Creates a product with its variants (opening stock included). New products start as drafts. */
export const POST = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseProductInput(await readBody(request), 'create');
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  const product = await createProduct(admin, parsed.value);
  refreshShop();
  return Response.json({ product }, { status: 201 });
});
