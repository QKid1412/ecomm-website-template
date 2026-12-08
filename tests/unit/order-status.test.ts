import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isOrderStatus, NEXT_STATUSES, ORDER_STATUSES } from '../../app/lib/order-status';

describe('order lifecycle', () => {
  it('moves only forward: processing → shipped → delivered, cancelled before shipping', () => {
    assert.deepEqual(NEXT_STATUSES.processing, ['shipped', 'cancelled']);
    assert.deepEqual(NEXT_STATUSES.shipped, ['delivered', 'refunded']);
    assert.deepEqual(NEXT_STATUSES.delivered, ['refunded']);
    for (const terminal of ['cancelled', 'refunded'] as const) {
      assert.deepEqual(NEXT_STATUSES[terminal], [], terminal);
    }
  });

  it('nothing moves back to processing, and only unshipped orders can be cancelled', () => {
    for (const status of ORDER_STATUSES) {
      assert.ok(!NEXT_STATUSES[status].includes('processing'), status);
      if (status !== 'processing') assert.ok(!NEXT_STATUSES[status].includes('cancelled'), status);
    }
  });

  it('a shipped order can no longer be cancelled (and refunded) from the studio', () => {
    assert.ok(!NEXT_STATUSES.shipped.includes('cancelled'));
  });

  it('every target is a known status', () => {
    for (const status of ORDER_STATUSES) {
      for (const next of NEXT_STATUSES[status]) assert.ok(isOrderStatus(next));
    }
    assert.equal(isOrderStatus('completed'), false);
    assert.equal(isOrderStatus(undefined), false);
  });
});
