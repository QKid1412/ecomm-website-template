import { recordTracking } from '@/app/db/queries/orders';
import { HttpError, readBody, route, valid } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { notifyCustomer } from '@/app/lib/checkout/status';
import { parseTrackingUpdate } from '@/app/lib/studio/order-input';
import { isUuid } from '@/app/lib/validation';

/**
 * `{ carrier?, tracking_number, notify? }`: tracking added or corrected after an order has
 * shipped. Stored on the order (for the studio and the customer) and recorded as activity, and
 * emailed to the customer unless `notify` is false.
 */
export const POST = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Order not found');

    const update = valid(parseTrackingUpdate(await readBody(request)));
    const tracking = { carrier: update.carrier, number: update.trackingNumber };
    if (!(await recordTracking(admin, id, { ...tracking, notified: update.notify }))) {
      throw new HttpError(409, 'Tracking can be changed only once an order has shipped');
    }
    if (update.notify) notifyCustomer(id, 'tracking', tracking);
    return Response.json({ ok: true }, { status: 201 });
  }
);
