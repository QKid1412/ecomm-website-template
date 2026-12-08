import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { composeOrderEmail, composeOwnerOrderEmail } from '../../app/lib/checkout/order-email';
import { emailHtml, fromWithName } from '../../app/lib/email-html';

const ORDER = {
  id: 'a1b2c3d4-0000-4000-8000-000000000000',
  total: 108,
  shipping: 8,
  items: [{ product: { name: 'Linen Throw' }, variant: 'Oat', quantity: 2, price: 50 }],
  shipping_address: {
    fullName: 'Sam Example',
    email: 'sam@example.test',
    city: 'Portland',
    state: 'OR',
    country: 'US',
  },
};

describe('HTML email', () => {
  it('escapes everything and keeps the text', () => {
    const html = emailHtml('Hello <script>alert(1)</script> & "you"', 'Shop <b>');
    assert.doesNotMatch(html, /<script>|<b>/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;you&quot;/);
    assert.match(html, /Shop &lt;b&gt;/);
  });

  it('turns a link on its own line into a button, and other links into links', () => {
    const html = emailHtml(
      'Read https://shop.example.test/policies/returns.\n\nhttps://shop.example.test/orders/1',
      'Shop'
    );
    assert.match(html, /<a href="https:\/\/shop\.example\.test\/policies\/returns"[^>]*>/);
    assert.match(html, />View your order<\/a>/);
  });

  it('does not link a quote-breaking URL', () => {
    const html = emailHtml('https://example.test/"onmouseover="x', '');
    assert.doesNotMatch(html, /href="[^"]*"onmouseover/);
  });

  it('names the sender after the store unless the address already has a name', () => {
    assert.equal(fromWithName('orders@shop.test', 'North & Co'), '"North & Co" <orders@shop.test>');
    assert.equal(
      fromWithName('orders@shop.test', 'Bad "<name>"\r\n'),
      '"Bad name" <orders@shop.test>'
    );
    assert.equal(fromWithName('Shop <orders@shop.test>', 'Other'), 'Shop <orders@shop.test>');
    assert.equal(fromWithName('orders@shop.test', ''), 'orders@shop.test');
  });
});

describe('order emails link on a line of their own', () => {
  it('ends each customer email with the order link', () => {
    for (const kind of ['confirmed', 'shipped', 'cancelled', 'refunded', 'returned'] as const) {
      assert.match(
        composeOrderEmail(kind, ORDER).text,
        /\n\nhttps?:\/\/\S+\/orders\/a1b2c3d4-\S+$/
      );
    }
  });

  it('tells the owner what was bought, by whom, with a studio link', () => {
    const { subject, text } = composeOwnerOrderEmail({
      ...ORDER,
      discount: { code: 'WELCOME10', amount: 5 },
    });
    assert.equal(subject, 'New order A1B2C3D4 — $108.00');
    assert.match(text, /2 items, \$108\.00 \(code WELCOME10\)/);
    assert.match(text, /2 × Linen Throw \(Oat\)/);
    assert.match(text, /For Sam Example, sam@example\.test, shipping to Portland, OR, US\./);
    assert.match(text, /\/admin\/orders\/a1b2c3d4-0000-4000-8000-000000000000$/);
  });
});
