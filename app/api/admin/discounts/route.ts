import { createDiscount } from '@/app/db/queries/discounts';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseDiscountInput } from '@/app/lib/studio/discount-input';

/** Creates a discount code. Codes apply at checkout only; nothing on the shop is cached. */
export const POST = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseDiscountInput(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  const discount = await createDiscount(admin, parsed.value);
  return Response.json({ discount }, { status: 201 });
});
