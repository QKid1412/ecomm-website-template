import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  encodeOrderMetadata,
  fromOtherEnvironment,
  paymentEnvironment,
  verifyPaymentIntentForOrder,
} from '../../app/lib/checkout/payment';

const USER = '11111111-1111-4111-8111-111111111111';
const VARIANT = '22222222-2222-4222-8222-222222222222';
const lines = [{ variantId: VARIANT, productId: VARIANT, quantity: 1, unitCents: 2000 }];

const intent = (metadata: Record<string, string>) => ({
  id: 'pi_test',
  status: 'succeeded',
  amount: 2000,
  amount_received: 2000,
  currency: 'usd',
  metadata,
});

describe('payment environments', () => {
  it('names the environment: an override, then Vercel, else development', () => {
    assert.equal(paymentEnvironment({}), 'development');
    assert.equal(paymentEnvironment({ VERCEL_ENV: 'production' }), 'production');
    assert.equal(paymentEnvironment({ VERCEL_ENV: 'preview' }), 'preview');
    assert.equal(
      paymentEnvironment({ VERCEL_ENV: 'production', PAYMENT_ENVIRONMENT: 'staging' }),
      'staging'
    );
  });

  it('tags new payments with the environment that created them', () => {
    const metadata = encodeOrderMetadata(USER, lines as never, {
      shippingCents: 0,
      discount: null,
    });
    assert.equal(metadata.environment, paymentEnvironment());
  });

  it('recognises another environment, and treats untagged (older) payments as its own', () => {
    assert.equal(fromOtherEnvironment({ environment: 'development' }, 'production'), true);
    assert.equal(fromOtherEnvironment({ environment: 'production' }, 'production'), false);
    assert.equal(fromOtherEnvironment({}, 'production'), false);
  });

  it("never verifies another environment's payment, so nothing records or refunds it", () => {
    const metadata = encodeOrderMetadata(USER, lines as never, {
      shippingCents: 0,
      discount: null,
    });
    const foreign = intent({ ...metadata, environment: 'somewhere-else' });
    const result = verifyPaymentIntentForOrder(foreign, USER);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 404);
    assert.equal(verifyPaymentIntentForOrder(intent(metadata), USER).ok, true);
  });
});
