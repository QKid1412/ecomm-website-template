import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { trackingFromChanges, trackingUrl } from '../../app/lib/tracking';

describe('order tracking', () => {
  it('reads the tracking a ship event recorded, or nothing', () => {
    assert.deepEqual(trackingFromChanges({ carrier: 'UPS', tracking_number: '1Z999' }), {
      carrier: 'UPS',
      number: '1Z999',
    });
    assert.deepEqual(trackingFromChanges({ carrier: '', tracking_number: '940011' }), {
      carrier: null,
      number: '940011',
    });
    for (const changes of [undefined, {}, { tracking_number: '' }, { tracking_number: 42 }])
      assert.equal(trackingFromChanges(changes as Record<string, unknown> | undefined), null);
  });

  it('links well-known carriers and encodes the number', () => {
    assert.match(trackingUrl({ carrier: 'USPS', number: '9400 11' })!, /usps\.com.*9400%2011$/);
    assert.match(trackingUrl({ carrier: 'ups', number: '1Z' })!, /^https:\/\/www\.ups\.com\//);
    assert.match(trackingUrl({ carrier: 'FedEx Ground', number: '1' })!, /fedex\.com/);
    assert.match(trackingUrl({ carrier: 'Canada Post', number: '1' })!, /canadapost/);
  });

  it('gives no link for an unknown or missing carrier', () => {
    assert.equal(trackingUrl({ carrier: 'Local courier', number: '1' }), null);
    assert.equal(trackingUrl({ carrier: null, number: '1' }), null);
    // "ups" inside another word is not UPS.
    assert.equal(trackingUrl({ carrier: 'Groupshipping', number: '1' }), null);
  });
});
