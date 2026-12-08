import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { composeOrderEmail } from '../../app/lib/checkout/order-email';

const ORDER = {
  id: 'a1b2c3d4-0000-4000-8000-000000000000',
  total: 108,
  shipping: 8,
  items: [{ product: { name: 'Sandalwood Mala' }, variant: '', quantity: 2, price: 50 }],
};

describe('order emails', () => {
  it('confirms with the lines, shipping, total and a link to the order', () => {
    const { subject, text } = composeOrderEmail('confirmed', ORDER);
    assert.equal(subject, 'Your order A1B2C3D4');
    assert.match(text, /2 × Sandalwood Mala — \$100\.00/);
    assert.match(text, /Shipping \$8\.00\nTotal \$108\.00/);
    assert.match(text, /\/orders\/a1b2c3d4-0000-4000-8000-000000000000$/);
  });

  it('names the chosen options as bought', () => {
    const order = { ...ORDER, items: [{ ...ORDER.items[0], variant: '45 cm / Gold' }] };
    assert.match(
      composeOrderEmail('confirmed', order).text,
      /2 × Sandalwood Mala \(45 cm \/ Gold\)/
    );
  });

  it('says when shipping is free, and shows a discount', () => {
    assert.match(composeOrderEmail('confirmed', { ...ORDER, shipping: 0 }).text, /Shipping free/);
    const discounted = composeOrderEmail('confirmed', {
      ...ORDER,
      discount: { code: 'WELCOME10', amount: 5 },
    }).text;
    assert.match(discounted, /Discount WELCOME10/);
  });

  it('states the refunded amount on cancellation and sell-out', () => {
    for (const kind of ['cancelled', 'refunded'] as const) {
      assert.match(composeOrderEmail(kind, ORDER).text, /\$108\.00 (was )?refunded/, kind);
    }
  });

  it('tells the customer about a refund after shipping', () => {
    const { subject, text } = composeOrderEmail('returned', ORDER);
    assert.equal(subject, 'Order A1B2C3D4 has been refunded');
    assert.match(text, /refunded \$108\.00/);
  });

  it('includes the tracking number when the order ships with one', () => {
    const text = composeOrderEmail('shipped', ORDER, { carrier: 'UPS', number: '1Z999' }).text;
    assert.match(text, /Tracking: UPS 1Z999/);
    assert.doesNotMatch(composeOrderEmail('shipped', ORDER).text, /Tracking/);
  });

  it('sends corrected tracking on its own', () => {
    const { subject, text } = composeOrderEmail('tracking', ORDER, {
      carrier: null,
      number: 'AB1234',
    });
    assert.equal(subject, 'Tracking for order A1B2C3D4');
    assert.match(text, /Tracking: AB1234/);
  });
});
