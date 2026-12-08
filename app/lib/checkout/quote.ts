import { findDiscountByCode } from '@/app/db/queries/discounts';
import { getSettings } from '@/app/db/queries/settings';
import { HttpError } from '@/app/lib/api';
import { shippingFor } from '@/app/lib/settings';
import { discountFor, normalizeCode, UNUSABLE } from './discounts';
import { centsToDecimal } from './money';
import { MIN_CHARGE_CENTS, type AppliedDiscount, type CartLine } from './payment';
import { priceCartLines } from './pricing';

/**
 * A code from the browser, checked against the stored rule; never an amount. Any unusable code
 * gets the same answer, so codes cannot be probed one condition at a time.
 */
async function applyDiscountCode(
  input: unknown,
  subtotal: number,
  userId: string
): Promise<AppliedDiscount | null> {
  if (input === undefined || input === null || input === '') return null;
  const code = normalizeCode(input);
  const rule = code ? await findDiscountByCode(code, userId) : null;
  const applied = rule ? discountFor(rule, subtotal) : null;
  if (!rule || !applied?.ok) {
    const error = applied && !applied.ok ? applied.error : UNUSABLE;
    throw new HttpError(400, error, { fields: { discount_code: error } });
  }
  return { id: rule.id, code: rule.code, cents: applied.cents };
}

/**
 * What an order costs, worked out only from the database and the store's settings: prices from
 * the catalogue, the discount from its stored rule, shipping on the discounted subtotal. A code
 * held by other customers' checkouts up to its limit is refused; the customer's own hold is not.
 */
export async function quoteOrder(lines: CartLine[], discountCode: unknown, userId: string) {
  const [priced, settings] = await Promise.all([priceCartLines(lines), getSettings()]);
  const discount = await applyDiscountCode(discountCode, priced.subtotalCents, userId);
  const afterDiscount = priced.subtotalCents - (discount?.cents ?? 0);
  const shippingCents = shippingFor(afterDiscount, settings.shipping);
  const amountCents = afterDiscount + shippingCents;
  if (amountCents < MIN_CHARGE_CENTS) {
    throw new HttpError(400, 'Order total is below the minimum charge');
  }
  return { priced, discount, shippingCents, amountCents };
}

/** The quote as the browser sees it: decimal amounts, the code but not its id. */
export const quoteResponse = (quote: Awaited<ReturnType<typeof quoteOrder>>) => ({
  subtotal: centsToDecimal(quote.priced.subtotalCents),
  shipping: centsToDecimal(quote.shippingCents),
  discount: quote.discount
    ? { code: quote.discount.code, amount: centsToDecimal(quote.discount.cents) }
    : null,
  amount: centsToDecimal(quote.amountCents),
});
