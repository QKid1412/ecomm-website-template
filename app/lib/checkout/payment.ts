/**
 * Pure checkout rules (no I/O), shared by server and browser. The browser sends only variant ids,
 * quantities, an address and optionally a discount code; the server prices the order, applies
 * the discount and the store's shipping rule, and writes the result into PaymentIntent metadata
 * (only the secret key can write it). Orders are recorded from that metadata once Stripe reports
 * the payment, after checking that the amount paid is exactly what it describes.
 */

import { STORE_CURRENCY } from '../format';
import { isUuid } from '../validation';

export const CURRENCY = STORE_CURRENCY.toLowerCase();
export const MAX_LINES = 20;
export const MAX_QUANTITY_PER_LINE = 99;
export const MIN_CHARGE_CENTS = 50; // Stripe minimum for USD, EUR, GBP, CAD, AUD

const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9]{8,64}$/;

/** One purchasable variant and how many. */
export interface CartLine {
  variantId: string;
  quantity: number;
}

export interface PricedLine extends CartLine {
  unitCents: number;
}

export interface ShippingAddress {
  fullName: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
}

/** A discount as applied to one order. */
export interface AppliedDiscount {
  id: string;
  code: string;
  cents: number;
}

export type Result<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/**
 * Which environment created a payment. Production, preview deployments and local development
 * often share one Stripe account (test mode), and a Stripe webhook delivers every payment to the
 * URL it points at; each environment handles only its own. `PAYMENT_ENVIRONMENT` overrides, e.g.
 * for a second deployment of the same project. Deliberately not the site address: adding a custom
 * domain must not orphan payments already under way.
 */
export function paymentEnvironment(env: Record<string, string | undefined> = process.env) {
  return env.PAYMENT_ENVIRONMENT || env.VERCEL_ENV || 'development';
}

/** Created by another environment. Untagged payments (made before tagging) count as this one's. */
export function fromOtherEnvironment(
  metadata: Record<string, string> | null | undefined,
  current = paymentEnvironment()
) {
  const tag = metadata?.environment;
  return Boolean(tag) && tag !== current;
}

/** Reads only variant_id and quantity (client prices are ignored); merges duplicates. */
export function parseCartLines(input: unknown): Result<CartLine[]> {
  if (!Array.isArray(input) || input.length === 0) return fail(400, 'Your bag is empty');
  if (input.length > MAX_LINES) return fail(400, `An order can have at most ${MAX_LINES} lines`);

  const merged = new Map<string, number>();
  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null) return fail(400, 'Invalid order line');
    const { variant_id: variantId, quantity } = raw as { variant_id?: unknown; quantity?: unknown };

    if (!isUuid(variantId)) {
      return fail(400, 'Invalid product');
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) {
      return fail(400, 'Quantity must be a whole number of at least 1');
    }

    const key = variantId.toLowerCase();
    const total = (merged.get(key) ?? 0) + quantity;
    if (total > MAX_QUANTITY_PER_LINE) {
      return fail(400, `At most ${MAX_QUANTITY_PER_LINE} of one product per order`);
    }
    merged.set(key, total);
  }

  return {
    ok: true,
    value: [...merged].map(([variantId, quantity]) => ({ variantId, quantity })),
  };
}

export function subtotalCents(lines: { unitCents: number; quantity: number }[]): number {
  return lines.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
}

/** The checkout form's address, bounded and normalised; null if incomplete. */
export function parseShippingAddress(input: unknown): ShippingAddress | null {
  if (typeof input !== 'object' || input === null) return null;
  const source = input as Record<string, unknown>;
  const field = (...keys: string[]) => {
    const values = keys.map((key) => source[key]).filter((value) => typeof value === 'string');
    return (values as string[]).join(' ').trim().slice(0, 200);
  };

  const address: ShippingAddress = {
    fullName: field('fullName') || field('firstName', 'lastName'),
    address: field('address'),
    city: field('city'),
    state: field('state'),
    postalCode: field('postalCode') || field('zipCode'),
    country: field('country').toUpperCase(),
    phone: field('phone'),
  };
  const complete = address.fullName && address.address && address.city && address.postalCode;
  return complete && /^[A-Z]{2}$/.test(address.country) ? address : null;
}

/** Stripe's PaymentIntent `shipping` shape, so the address travels with the payment. */
export function toStripeShipping(address: ShippingAddress) {
  return {
    name: address.fullName,
    phone: address.phone || undefined,
    address: {
      line1: address.address,
      city: address.city,
      state: address.state || undefined,
      postal_code: address.postalCode,
      country: address.country,
    },
  };
}

interface StripeShippingLike {
  name?: string | null;
  phone?: string | null;
  address?: {
    line1?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
  } | null;
}

export function fromStripeShipping(shipping: StripeShippingLike | null | undefined) {
  if (!shipping?.address) return null;
  return parseShippingAddress({
    fullName: shipping.name,
    phone: shipping.phone,
    address: shipping.address.line1,
    city: shipping.address.city,
    state: shipping.address.state,
    postalCode: shipping.address.postal_code,
    country: shipping.address.country,
  });
}

// Metadata values are capped at 500 chars, so lines span `lines_0..N`, split between lines.
const METADATA_CHUNK = 450;
/** Bumped if the line encoding ever changes, so old payments are still read correctly. */
const LINES_FORMAT = 'v1';

/** A paid line as read back from metadata: variant id, quantity, unit price in cents. */
export interface EncodedLine {
  id: string;
  quantity: number;
  unitCents: number;
}

/** What the server charged: the amount is always subtotal − discount + shipping. */
export function encodeOrderMetadata(
  userId: string,
  lines: PricedLine[],
  totals: { shippingCents: number; discount: AppliedDiscount | null }
): Record<string, string> {
  const subtotal = subtotalCents(lines);
  const discount = totals.discount?.cents ?? 0;
  const metadata: Record<string, string> = {
    userId,
    environment: paymentEnvironment(),
    lines_format: LINES_FORMAT,
    line_count: String(lines.length),
    shipping_cents: String(totals.shippingCents),
    discount_cents: String(discount),
    amount_cents: String(subtotal - discount + totals.shippingCents),
    ...(totals.discount
      ? { discount_id: totals.discount.id, discount_code: totals.discount.code }
      : {}),
  };

  let chunk = '';
  let index = 0;
  for (const line of lines) {
    const encoded = `${line.variantId}:${line.quantity}:${line.unitCents}`;
    if (chunk && chunk.length + 1 + encoded.length > METADATA_CHUNK) {
      metadata[`lines_${index++}`] = chunk;
      chunk = '';
    }
    chunk = chunk ? `${chunk},${encoded}` : encoded;
  }
  if (chunk) metadata[`lines_${index}`] = chunk;

  return metadata;
}

export function decodeOrderLines(metadata: Record<string, string>): EncodedLine[] | null {
  if (metadata.lines_format !== LINES_FORMAT) return null;
  const parts: string[] = [];
  for (let index = 0; metadata[`lines_${index}`] !== undefined; index++) {
    parts.push(metadata[`lines_${index}`]);
  }
  if (parts.length === 0) return null;

  const lines: EncodedLine[] = [];
  for (const encoded of parts.join(',').split(',')) {
    const [id, quantity, unitCents] = encoded.split(':');
    const parsed = { id, quantity: Number(quantity), unitCents: Number(unitCents) };
    if (
      !isUuid(parsed.id) ||
      !Number.isInteger(parsed.quantity) ||
      parsed.quantity < 1 ||
      !Number.isSafeInteger(parsed.unitCents) ||
      parsed.unitCents < 0
    ) {
      return null;
    }
    lines.push(parsed);
  }

  return lines.length === Number(metadata.line_count) ? lines : null;
}

export function isPaymentIntentId(value: unknown): value is string {
  return typeof value === 'string' && PAYMENT_INTENT_ID.test(value);
}

export interface PaymentIntentLike {
  id: string;
  status: string;
  amount: number;
  amount_received: number;
  currency: string;
  metadata: Record<string, string>;
}

const cents = (value: string | undefined) =>
  value !== undefined && /^\d{1,9}$/.test(value) ? Number(value) : null;

/**
 * A PaymentIntent this server created for this user, fully paid, whose amount is exactly its
 * priced lines, less the discount it recorded, plus the shipping it recorded.
 */
export function verifyPaymentIntentForOrder(
  paymentIntent: PaymentIntentLike,
  userId: string
): Result<{
  lines: EncodedLine[];
  subtotalCents: number;
  shippingCents: number;
  discount: AppliedDiscount | null;
  amountCents: number;
}> {
  // Another environment's payment is unknown here: never recorded, and never refunded from here.
  if (fromOtherEnvironment(paymentIntent.metadata)) return fail(404, 'Unknown payment');
  // Ownership first, so nothing about another user's payment is disclosed.
  if (paymentIntent.metadata?.userId !== userId) {
    return fail(403, 'This payment does not belong to your account');
  }
  if (paymentIntent.status !== 'succeeded') {
    return fail(402, 'This payment has not been completed');
  }
  if (paymentIntent.currency !== CURRENCY) {
    return fail(400, 'Unexpected payment currency');
  }

  const lines = decodeOrderLines(paymentIntent.metadata);
  if (!lines) return fail(400, 'This payment was not created by this store’s checkout');

  const subtotal = subtotalCents(lines);
  const shipping = cents(paymentIntent.metadata.shipping_cents);
  const discountCents = cents(paymentIntent.metadata.discount_cents ?? '0');
  const { discount_id: discountId, discount_code: discountCode } = paymentIntent.metadata;
  if (
    shipping === null ||
    discountCents === null ||
    discountCents > subtotal ||
    (discountCents > 0 && (!isUuid(discountId) || !discountCode))
  ) {
    return fail(400, 'This payment was not created by this store’s checkout');
  }

  const amountCents = subtotal - discountCents + shipping;
  if (
    amountCents !== paymentIntent.amount ||
    paymentIntent.amount_received !== paymentIntent.amount ||
    String(amountCents) !== paymentIntent.metadata.amount_cents
  ) {
    return fail(400, 'Payment amount does not match the order');
  }

  return {
    ok: true,
    value: {
      lines,
      subtotalCents: subtotal,
      shippingCents: shipping,
      discount:
        discountCents > 0 ? { id: discountId, code: discountCode, cents: discountCents } : null,
      amountCents,
    },
  };
}
