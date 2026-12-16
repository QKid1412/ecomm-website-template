import { getOrderForUser } from '@/app/db/queries/orders';
import { HttpError, route } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { isUuid } from '@/app/lib/validation';

/** Another customer's order id is indistinguishable from a missing one. */
export const GET = route(
  async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const user = await requireUser();
    const { id } = await params;
    const order = isUuid(id) ? await getOrderForUser(id, user.id) : null;
    if (!order) throw new HttpError(404, 'Order not found');
    return Response.json({ order });
  }
);
