import { updateDiscount } from '@/app/db/queries/discounts';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseDiscountInput } from '@/app/lib/studio/discount-input';
import { isUuid } from '@/app/lib/validation';

type Context = { params: Promise<{ id: string }> };

/**
 * Replaces a discount's rule. Discounts are never deleted — orders keep their code — so a code
 * that should stop working is switched off instead.
 */
export const PATCH = route(async (request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Discount not found');
  const parsed = parseDiscountInput(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  await updateDiscount(admin, id, parsed.value);
  return Response.json({ ok: true });
});
