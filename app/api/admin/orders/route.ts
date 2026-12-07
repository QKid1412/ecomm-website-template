import { listOrders } from '@/app/db/queries/orders';
import { HttpError, route } from '@/app/lib/api';
import { requireAdmin } from '@/app/lib/auth/server';
import { isOrderStatus } from '@/app/lib/order-status';

export const GET = route(async (request: Request) => {
  await requireAdmin();
  const status = new URL(request.url).searchParams.get('status') ?? undefined;
  if (!(status === undefined || isOrderStatus(status))) throw new HttpError(400, 'Unknown status');
  return Response.json({ orders: await listOrders(status) });
});
