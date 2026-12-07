/**
 * Deterministic unit tests for checkout money and payment rules.
 * No database, network or Stripe — run with `npm test`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { centsToDecimal, toCents } from '../../app/lib/checkout/money';
import {
  decodeOrderLines,
  encodeOrderMetadata,
  isPaymentIntentId,
  MAX_LINES,
  MAX_QUANTITY_PER_LINE,
  fromStripeShipping,
  parseShippingAddress,
  subtotalCents,
  toStripeShipping,
  parseCartLines,
  verifyPaymentIntentForOrder,
  type PaymentIntentLike,
  type PricedLine,
} from '../../app/lib/checkout/payment';
import { freeShippingRemaining, shippingFor } from '../../app/lib/settings';

const P1 = '7a2e5f10-0000-4000-8000-000000000001';
const P2 = '7a2e5f10-0000-4000-8000-000000000002';
const USER = '9e5b4032-59c3-41f1-8502-7c3bfd639ee3';
const OTHER_USER = 'f460138f-629a-4086-9d4e-8e06b6eb863c';

describe('money', () => {
  it('converts numeric(10,2) strings to integer cents without floating point', () => {
    assert.equal(toCents('129.99'), 12999);
    assert.equal(toCents('0.10'), 10);
    assert.equal(toCents('0.1'), 10);
    assert.equal(toCents('100'), 10000);
    assert.equal(toCents('99999999.99'), 9999999999);
    // The classic float trap: 0.1 + 0.2 must be exactly 30 cents.
    assert.equal(toCents('0.1') + toCents('0.2'), 30);
  });

  it('rejects malformed or negative money values', () => {
    for (const bad of ['', '-1.00', '1.234', 'abc', '1e3', '1,00', 'NaN']) {
      assert.throws(() => toCents(bad), /Invalid money value/, bad);
    }
  });

  it('formats cents back to two decimals', () => {
    assert.equal(centsToDecimal(12999), '129.99');
    assert.equal(centsToDecimal(5), '0.05');
    assert.equal(centsToDecimal(10000), '100.00');
    assert.throws(() => centsToDecimal(-1));
    assert.throws(() => centsToDecimal(1.5));
  });

  it('totals lines in cents', () => {
    const lines: PricedLine[] = [
      { variantId: P1, quantity: 3, unitCents: 10 },
      { variantId: P2, quantity: 1, unitCents: 20 },
    ];
    assert.equal(subtotalCents(lines), 50);
  });
});

describe('parseCartLines', () => {
  it('reads only variant_id and quantity, ignoring client prices and totals', () => {
    const result = parseCartLines([
      { variant_id: P1, quantity: 2, price: 0.01, price_at_time: 1, total: 1, subtotal: 1 },
    ]);
    assert.deepEqual(result, { ok: true, value: [{ variantId: P1, quantity: 2 }] });
  });

  it('merges duplicate products', () => {
    const result = parseCartLines([
      { variant_id: P1, quantity: 2 },
      { variant_id: P1.toUpperCase(), quantity: 3 },
    ]);
    assert.deepEqual(result, { ok: true, value: [{ variantId: P1, quantity: 5 }] });
  });

  for (const [label, quantity] of [
    ['zero', 0],
    ['negative', -1],
    ['fractional', 1.5],
    ['string', '2'],
    ['huge', 1e9],
    ['just over the cap', MAX_QUANTITY_PER_LINE + 1],
  ] as const) {
    it(`rejects a ${label} quantity`, () => {
      const result = parseCartLines([{ variant_id: P1, quantity }]);
      assert.equal(result.ok, false);
    });
  }

  it('rejects a merged quantity over the per-line cap', () => {
    const result = parseCartLines([
      { variant_id: P1, quantity: MAX_QUANTITY_PER_LINE },
      { variant_id: P1, quantity: 1 },
    ]);
    assert.equal(result.ok, false);
  });

  it('rejects malformed product ids, empty carts and oversized carts', () => {
    assert.equal(parseCartLines([{ variant_id: 'not-a-uuid', quantity: 1 }]).ok, false);
    assert.equal(parseCartLines([{ variant_id: "1' or '1'='1", quantity: 1 }]).ok, false);
    assert.equal(parseCartLines([]).ok, false);
    assert.equal(parseCartLines(undefined).ok, false);
    assert.equal(parseCartLines('[]').ok, false);
    const tooMany = Array.from({ length: MAX_LINES + 1 }, (_, i) => ({
      variant_id: `7a2e5f10-0000-4000-8000-${String(i).padStart(12, '0')}`,
      quantity: 1,
    }));
    assert.equal(parseCartLines(tooMany).ok, false);
  });
});

/** Lines as decoded from metadata: the variant id under `id`. */
const encoded = (lines: PricedLine[]) =>
  lines.map(({ variantId, ...rest }) => ({ id: variantId, ...rest }));

const NO_EXTRAS = { shippingCents: 0, discount: null };
const DISCOUNT_ID = '3c1f0a52-0000-4000-8000-000000000001';

describe('PaymentIntent metadata', () => {
  it('round-trips priced lines, including carts that need several metadata keys', () => {
    const lines: PricedLine[] = Array.from({ length: MAX_LINES }, (_, i) => ({
      variantId: `7a2e5f10-0000-4000-8000-${String(i).padStart(12, '0')}`,
      quantity: (i % 5) + 1,
      unitCents: 1000 + i,
    }));
    const metadata = encodeOrderMetadata(USER, lines, NO_EXTRAS);
    for (const value of Object.values(metadata)) assert.ok(value.length <= 500);
    assert.ok(metadata.lines_1, 'expected the lines to span more than one key');
    assert.equal(metadata.lines_format, 'v1');
    assert.deepEqual(decodeOrderLines(metadata), encoded(lines));
  });

  it('records shipping, the discount and the amount charged', () => {
    const lines: PricedLine[] = [{ variantId: P1, quantity: 2, unitCents: 5000 }];
    const metadata = encodeOrderMetadata(USER, lines, {
      shippingCents: 800,
      discount: { id: DISCOUNT_ID, code: 'WELCOME10', cents: 1000 },
    });
    assert.equal(metadata.shipping_cents, '800');
    assert.equal(metadata.discount_cents, '1000');
    assert.equal(metadata.discount_code, 'WELCOME10');
    assert.equal(metadata.amount_cents, String(10000 - 1000 + 800));
  });

  it('refuses metadata it did not write', () => {
    assert.equal(decodeOrderLines({}), null);
    assert.equal(decodeOrderLines({ lines_0: `${P1}:2:100`, line_count: '1' }), null);
    const v1 = { lines_format: 'v1' };
    assert.equal(decodeOrderLines({ ...v1, lines_0: 'garbage', line_count: '1' }), null);
    assert.equal(decodeOrderLines({ ...v1, lines_0: `${P1}:1:100`, line_count: '2' }), null);
    assert.equal(decodeOrderLines({ ...v1, lines_0: `${P1}:0:100`, line_count: '1' }), null);
    assert.equal(decodeOrderLines({ ...v1, lines_0: `${P1}:1:-5`, line_count: '1' }), null);
  });

  it('recognises PaymentIntent ids', () => {
    assert.ok(isPaymentIntentId('pi_3UMHJ2P8HJy5PcYd1qE6keGu'));
    assert.ok(!isPaymentIntentId('pi_3UMHJ2P8HJy5PcYd1qE6keGu_secret_abc'));
    assert.ok(!isPaymentIntentId('ch_123456789'));
    assert.ok(!isPaymentIntentId(42));
  });
});

describe('verifyPaymentIntentForOrder', () => {
  const lines: PricedLine[] = [
    { variantId: P1, quantity: 2, unitCents: 12999 },
    { variantId: P2, quantity: 1, unitCents: 8999 },
  ];
  const amount = 2 * 12999 + 8999;
  const valid = (): PaymentIntentLike => ({
    id: 'pi_test1234567890',
    status: 'succeeded',
    amount,
    amount_received: amount,
    currency: 'usd',
    metadata: encodeOrderMetadata(USER, lines, NO_EXTRAS),
  });

  it('accepts a succeeded, owned, fully-paid PaymentIntent and returns its lines', () => {
    assert.deepEqual(verifyPaymentIntentForOrder(valid(), USER), {
      ok: true,
      value: {
        lines: encoded(lines),
        subtotalCents: amount,
        shippingCents: 0,
        discount: null,
        amountCents: amount,
      },
    });
  });

  it("rejects another user's PaymentIntent (403)", () => {
    const result = verifyPaymentIntentForOrder(valid(), OTHER_USER);
    assert.equal(result.ok, false);
    assert.equal(!result.ok && result.status, 403);
  });

  for (const status of [
    'requires_payment_method',
    'requires_confirmation',
    'processing',
    'canceled',
  ]) {
    it(`rejects status ${status} (402)`, () => {
      const result = verifyPaymentIntentForOrder({ ...valid(), status }, USER);
      assert.equal(!result.ok && result.status, 402);
    });
  }

  it('rejects a different currency', () => {
    assert.equal(verifyPaymentIntentForOrder({ ...valid(), currency: 'eur' }, USER).ok, false);
  });

  it('rejects an amount that does not match the priced lines', () => {
    assert.equal(
      verifyPaymentIntentForOrder({ ...valid(), amount: 100, amount_received: 100 }, USER).ok,
      false
    );
  });

  it('rejects a partially captured payment', () => {
    assert.equal(verifyPaymentIntentForOrder({ ...valid(), amount_received: 1 }, USER).ok, false);
  });

  it('rejects a PaymentIntent without this store’s order metadata', () => {
    const foreign = { ...valid(), metadata: { userId: USER } };
    assert.equal(verifyPaymentIntentForOrder(foreign, USER).ok, false);
  });

  it('rejects tampered amount_cents metadata', () => {
    const pi = valid();
    pi.metadata = { ...pi.metadata, amount_cents: '100' };
    assert.equal(verifyPaymentIntentForOrder(pi, USER).ok, false);
  });

  it('verifies shipping as recorded, and refuses a payment that skipped it', () => {
    const small: PricedLine[] = [{ variantId: P1, quantity: 1, unitCents: 8999 }];
    const pi = {
      ...valid(),
      amount: 9799,
      amount_received: 9799,
      metadata: encodeOrderMetadata(USER, small, { shippingCents: 800, discount: null }),
    };
    assert.deepEqual(verifyPaymentIntentForOrder(pi, USER), {
      ok: true,
      value: {
        lines: encoded(small),
        subtotalCents: 8999,
        shippingCents: 800,
        discount: null,
        amountCents: 9799,
      },
    });
    assert.equal(
      verifyPaymentIntentForOrder({ ...pi, amount: 8999, amount_received: 8999 }, USER).ok,
      false
    );
    assert.equal(
      verifyPaymentIntentForOrder(
        { ...pi, metadata: { ...pi.metadata, shipping_cents: '0' } },
        USER
      ).ok,
      false
    );
  });

  it('verifies a discount as recorded, and refuses an inflated or orphaned one', () => {
    const discount = { id: DISCOUNT_ID, code: 'WELCOME10', cents: 2000 };
    const charged = amount - 2000;
    const pi = {
      ...valid(),
      amount: charged,
      amount_received: charged,
      metadata: encodeOrderMetadata(USER, lines, { shippingCents: 0, discount }),
    };
    assert.deepEqual(verifyPaymentIntentForOrder(pi, USER), {
      ok: true,
      value: {
        lines: encoded(lines),
        subtotalCents: amount,
        shippingCents: 0,
        discount,
        amountCents: charged,
      },
    });
    // A larger discount than was charged for.
    assert.equal(
      verifyPaymentIntentForOrder(
        { ...pi, metadata: { ...pi.metadata, discount_cents: '5000' } },
        USER
      ).ok,
      false
    );
    // A discount with no code it came from.
    const { discount_id: _id, ...orphan } = pi.metadata;
    assert.equal(verifyPaymentIntentForOrder({ ...pi, metadata: orphan }, USER).ok, false);
    // More than the subtotal.
    assert.equal(
      verifyPaymentIntentForOrder(
        { ...pi, metadata: { ...pi.metadata, discount_cents: String(amount + 1) } },
        USER
      ).ok,
      false
    );
  });
});

describe('shipping', () => {
  const rule = { flatRateCents: 800, freeFromCents: 15000 };

  it('charges the flat rate below the threshold and nothing from it', () => {
    assert.equal(shippingFor(1, rule), 800);
    assert.equal(shippingFor(14999, rule), 800);
    assert.equal(shippingFor(15000, rule), 0);
    assert.equal(shippingFor(99999, rule), 0);
    assert.equal(shippingFor(0, rule), 0, 'an empty order ships nothing');
  });

  it('never ships free without a threshold', () => {
    assert.equal(shippingFor(1_000_000, { flatRateCents: 500, freeFromCents: null }), 500);
    assert.equal(freeShippingRemaining(1000, { flatRateCents: 500, freeFromCents: null }), 0);
    assert.equal(freeShippingRemaining(1000, rule), 14000);
    assert.equal(freeShippingRemaining(20000, rule), 0);
  });

  const form = {
    firstName: 'Ada',
    lastName: 'Tester',
    email: 'ignored@example.test',
    address: '1 Test St',
    city: 'Testville',
    state: 'CA',
    zipCode: '94105',
    country: 'us',
    phone: '5555550100',
  };

  it('normalises the checkout form address and drops unknown fields', () => {
    assert.deepEqual(parseShippingAddress({ ...form, isAdmin: true }), {
      fullName: 'Ada Tester',
      address: '1 Test St',
      city: 'Testville',
      state: 'CA',
      postalCode: '94105',
      country: 'US',
      phone: '5555550100',
    });
  });

  it('rejects incomplete or malformed addresses', () => {
    assert.equal(parseShippingAddress(null), null);
    assert.equal(parseShippingAddress({ ...form, address: '' }), null);
    assert.equal(parseShippingAddress({ ...form, country: 'United States' }), null);
    assert.equal(parseShippingAddress({ ...form, zipCode: 12345 }), null);
  });

  it('round-trips through the Stripe PaymentIntent shipping shape', () => {
    const address = parseShippingAddress(form)!;
    assert.deepEqual(fromStripeShipping(toStripeShipping(address)), address);
    assert.equal(fromStripeShipping(null), null);
  });
});
