import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CHECKOUT_TTL_SECONDS,
  CLIENT_CHECKOUT_TTL_MS,
  paidTooLate,
} from '../../app/lib/checkout/expiry';

describe('checkout expiry', () => {
  const started = 1_800_000_000;

  it('accepts a payment made within the checkout window', () => {
    assert.equal(paidTooLate(started, started + 60), false);
    assert.equal(paidTooLate(started, started + CHECKOUT_TTL_SECONDS), false);
  });

  it('refuses a payment made after the window, however the time is reached', () => {
    assert.equal(paidTooLate(started, started + CHECKOUT_TTL_SECONDS + 1), true);
    assert.equal(paidTooLate(started, started + 7 * 24 * 3600), true);
  });

  it('cannot judge without a payment time', () => {
    assert.equal(paidTooLate(started, null), false);
  });

  it('the checkout page gives up before the server would refuse', () => {
    assert.ok(CLIENT_CHECKOUT_TTL_MS < CHECKOUT_TTL_SECONDS * 1000 - 10 * 60 * 1000);
  });
});
