import { addOrderNote } from '@/app/db/queries/studio-fulfilment';
import { HttpError, readBody, route, valid } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseOrderNote } from '@/app/lib/studio/order-input';
import { isUuid } from '@/app/lib/validation';

/** `{ note }`: an internal note on the order's history, never shown to the customer. */
export const POST = route(
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const admin = await requireAdminWrite();
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(404, 'Order not found');

    const { note } = valid(parseOrderNote(await readBody(request)));
    if (!(await addOrderNote(admin, id, note))) {
      throw new HttpError(404, 'Order not found');
    }
    return Response.json({ ok: true }, { status: 201 });
  }
);
