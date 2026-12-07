import { HttpError, readBody, route, unwrap } from '@/app/lib/api';
import { requireUser } from '@/app/lib/auth/server';
import {
  CURRENCY,
  encodeOrderMetadata,
  parseCartLines,
  parseShippingAddress,
  toStripeShipping,
} from '@/app/lib/checkout/payment';
import { quoteOrder, quoteResponse } from '@/app/lib/checkout/quote';
import { rateLimit } from '@/app/lib/rate-limit';
import { stripe } from '@/app/lib/stripe-server';

/** The browser sends products, quantities, an address and maybe a code; amounts come from Neon. */
export const POST = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('checkout', user.id);

  const body = await readBody(request);
  const lines = unwrap(parseCartLines(body.items));
  const address = parseShippingAddress(body.shipping_address);
  if (!address) throw new HttpError(400, 'A complete shipping address is required');

  const quote = await quoteOrder(lines, body.discount_code);

  const paymentIntent = await stripe.paymentIntents.create({
    amount: quote.amountCents,
    currency: CURRENCY,
    automatic_payment_methods: { enabled: true },
    shipping: toStripeShipping(address),
    metadata: encodeOrderMetadata(user.id, quote.priced.lines, {
      shippingCents: quote.shippingCents,
      discount: quote.discount,
    }),
  });

  return Response.json({ clientSecret: paymentIntent.client_secret, ...quoteResponse(quote) });
});
