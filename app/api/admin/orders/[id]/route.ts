import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { changeOrderStatus } from '@/app/lib/checkout/status';
import { isOrderStatus } from '@/app/lib/order-status';
import { refreshShop } from '@/app/lib/studio/refresh';
import { isUuid, unknownFields } from '@/app/lib/validation';

/**
 * `{ status }`: shipped, delivered, or cancelled (refund in full and restock). Each move is
 * recorded with the administrator in the same statement.
 */
export const PATCH = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Order not found');
    const body = await readBody(request);
    const unknown = unknownFields(body, ['status']);
    if (unknown) throw new HttpError(400, unknown);
    if (!isOrderStatus(body.status)) throw new HttpError(400, 'Unknown status');

    const { restocked } = await changeOrderStatus(admin, id, body.status);
    if (restocked) refreshShop();
    return Response.json({ ok: true });
  }
);
