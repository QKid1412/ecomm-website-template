import { adjustStock, getVariantStock } from '@/app/db/queries/studio';
import { HttpError, readBody, route, text } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { MAX_STOCK } from '@/app/lib/studio/product-input';
import { announceRestock } from '@/app/lib/stock-alerts';
import { isUuid } from '@/app/lib/validation';
import { refreshShop } from '@/app/lib/studio/refresh';

/**
 * `{ operation: 'add' | 'remove', quantity, reason }`. Atomic, logged with the admin and reason,
 * and never below zero. Checkout's own stock checks are unchanged.
 */
export const POST = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Variant not found');

    const body = await readBody(request);
    const unknown = Object.keys(body).filter(
      (key) => !['operation', 'quantity', 'reason'].includes(key)
    );
    const reason = text(body.reason);
    const fields: Record<string, string> = {};
    if (unknown.length) fields._ = `Unknown field: ${unknown.join(', ')}`;
    if (body.operation !== 'add' && body.operation !== 'remove') fields.operation = 'Add or remove';
    if (
      typeof body.quantity !== 'number' ||
      !Number.isInteger(body.quantity) ||
      body.quantity < 1 ||
      body.quantity > MAX_STOCK
    ) {
      fields.quantity = `A whole number from 1 to ${MAX_STOCK}`;
    }
    if (reason.length < 3 || reason.length > 200) fields.reason = 'A reason of 3–200 characters';
    if (Object.keys(fields).length)
      throw new HttpError(400, 'Some fields need attention', { fields });

    const delta = body.operation === 'add' ? (body.quantity as number) : -(body.quantity as number);
    const result = await adjustStock(admin, id, delta, reason);
    if (!result) {
      const stock = await getVariantStock(id);
      if (stock === null) throw new HttpError(404, 'Variant not found');
      throw new HttpError(409, `Only ${stock} in stock; nothing was removed`, {
        fields: { quantity: `At most ${stock}` },
      });
    }
    if (delta > 0) announceRestock(id);
    refreshShop();
    return Response.json({ stock: result.stock });
  }
);
