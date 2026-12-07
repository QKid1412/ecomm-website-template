import { getOrdersForUser } from '@/app/db/queries/orders';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { fulfilPaymentIntent } from '@/app/lib/checkout/fulfil';
import { isPaymentIntentId } from '@/app/lib/checkout/payment';
import { rateLimit } from '@/app/lib/rate-limit';

export const GET = route(async () => {
  const user = await requireUser();
  return Response.json({ orders: await getOrdersForUser(user.id) });
});

/** Takes only a PaymentIntent id; lines, money and address come from Stripe and Neon. */
export const POST = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('orderCreate', user.id);
  const { payment_intent_id: paymentIntentId } = await readBody(request);
  if (!isPaymentIntentId(paymentIntentId)) {
    throw new HttpError(400, 'A valid payment_intent_id is required');
  }
  const order = await fulfilPaymentIntent(paymentIntentId, user.id);
  return Response.json({ order }, { status: 201 });
});
