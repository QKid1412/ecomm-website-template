import { HttpError, readBody, route, valid } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { changeOrderStatus } from '@/app/lib/checkout/status';
import { parseOrderUpdate } from '@/app/lib/studio/order-input';
import { refreshShop } from '@/app/lib/studio/refresh';
import { isUuid } from '@/app/lib/validation';

/**
 * `{ status, carrier?, tracking_number?, notify?, reason? }`: shipped (with optional tracking,
 * emailed to the customer unless `notify` is false), delivered, or cancelled (refund in full and
 * restock). Each move is recorded with the administrator in the same statement.
 */
export const PATCH = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Order not found');

    const update = valid(parseOrderUpdate(await readBody(request)));
    const { restocked } = await changeOrderStatus(admin, id, update);
    if (restocked) refreshShop();
    return Response.json({ ok: true });
  }
);
