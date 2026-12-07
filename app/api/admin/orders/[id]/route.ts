import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdmin } from '@/app/lib/auth/server';
import { changeOrderStatus } from '@/app/lib/checkout/status';
import { isOrderStatus } from '@/app/lib/order-status';
import { rateLimit } from '@/app/lib/rate-limit';
import { isUuid } from '@/app/lib/validation';

/** `{ status }`: shipped, delivered, or cancelled (refund in full and restock). */
export const PATCH = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdmin();
    await rateLimit('adminWrite', admin.id);
    const { id } = await params;
    const { status } = await readBody(request);
    if (!isUuid(id)) throw new HttpError(404, 'Order not found');
    if (!isOrderStatus(status)) throw new HttpError(400, 'Unknown status');

    await changeOrderStatus(id, status);
    return Response.json({ ok: true });
  }
);
