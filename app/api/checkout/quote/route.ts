import { readBody, route, unwrap } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import { parseCartLines } from '@/app/lib/checkout/payment';
import { quoteOrder, quoteResponse } from '@/app/lib/checkout/quote';
import { rateLimit } from '@/app/lib/rate-limit';

/**
 * Prices the bag with a discount code before payment, so the shopper sees what the code takes
 * off. Limited per account, so codes cannot be guessed at speed. Nothing is reserved here: the
 * PaymentIntent route prices the order again and reserves a use of the code.
 */
export const POST = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('discountCheck', user.id);
  const body = await readBody(request);
  const lines = unwrap(parseCartLines(body.items));
  return Response.json(quoteResponse(await quoteOrder(lines, body.discount_code, user.id)));
});
