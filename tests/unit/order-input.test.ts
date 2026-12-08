import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { composeOrderEmail } from '../../app/lib/checkout/order-email';
import {
  parseOrderNote,
  parseOrderUpdate,
  parseTrackingUpdate,
} from '../../app/lib/studio/order-input';

const errorsOf = (body: unknown) => {
  const parsed = parseOrderUpdate(body);
  assert.equal(parsed.ok, false, JSON.stringify(body));
  return (parsed as { errors: Record<string, string> }).errors;
};

describe('studio order changes', () => {
  it('accepts a bare status and defaults to emailing the customer', () => {
    assert.deepEqual(parseOrderUpdate({ status: 'delivered' }), {
      ok: true,
      value: {
        status: 'delivered',
        carrier: null,
        trackingNumber: null,
        notify: true,
        reason: null,
      },
    });
  });

  it('accepts tracking when shipping, trimmed and as typed', () => {
    const parsed = parseOrderUpdate({
      status: 'shipped',
      carrier: '  Royal Mail ',
      tracking_number: ' AB123456789GB ',
      notify: false,
    });
    assert.ok(parsed.ok);
    assert.equal(parsed.value.carrier, 'Royal Mail');
    assert.equal(parsed.value.trackingNumber, 'AB123456789GB');
    assert.equal(parsed.value.notify, false);
  });

  it('treats empty tracking fields as absent', () => {
    const parsed = parseOrderUpdate({ status: 'shipped', carrier: '', tracking_number: '' });
    assert.ok(parsed.ok);
    assert.equal(parsed.value.trackingNumber, null);
  });

  it('refuses unknown statuses and fields', () => {
    assert.equal(errorsOf({ status: 'completed' }).status, 'Unknown status');
    assert.match(errorsOf({ status: 'shipped', refund: true })._, /Unknown field: refund/);
    assert.ok(errorsOf(null)._);
    assert.ok(errorsOf([])._);
  });

  it('allows tracking only when shipping, and a carrier only with a number', () => {
    assert.match(
      errorsOf({ status: 'cancelled', tracking_number: 'AB1234' }).tracking_number,
      /Only/
    );
    assert.match(errorsOf({ status: 'delivered', carrier: 'DHL' }).carrier, /Only/);
    assert.match(errorsOf({ status: 'shipped', carrier: 'DHL' }).tracking_number, /tracking/);
  });

  it('refuses malformed tracking numbers, long carriers and reasons, and non-boolean notify', () => {
    for (const tracking_number of ['AB1', '<script>', 'A'.repeat(41), '-AB1234', 12345678]) {
      assert.ok(
        errorsOf({ status: 'shipped', tracking_number }).tracking_number,
        String(tracking_number)
      );
    }
    assert.ok(
      errorsOf({ status: 'shipped', carrier: 'x'.repeat(61), tracking_number: 'AB1234' }).carrier
    );
    assert.ok(errorsOf({ status: 'cancelled', reason: 'x'.repeat(201) }).reason);
    assert.ok(errorsOf({ status: 'cancelled', reason: 42 }).reason);
    assert.ok(errorsOf({ status: 'shipped', notify: 'no' }).notify);
  });

  it('a refund after shipping needs a reason, for the history', () => {
    assert.ok(errorsOf({ status: 'refunded' }).reason);
    assert.ok(errorsOf({ status: 'refunded', reason: '   ' }).reason);
    const parsed = parseOrderUpdate({ status: 'refunded', reason: 'Arrived damaged' });
    assert.ok(parsed.ok);
    assert.equal(parsed.value.reason, 'Arrived damaged');
    assert.ok(parseOrderUpdate({ status: 'cancelled' }).ok, 'cancelling needs no reason');
  });

  it('tracking corrections need a valid number; carrier optional; notify defaults on', () => {
    assert.deepEqual(parseTrackingUpdate({ tracking_number: ' 1Z999AA1 ' }), {
      ok: true,
      value: { carrier: null, trackingNumber: '1Z999AA1', notify: true },
    });
    const quiet = parseTrackingUpdate({
      carrier: 'UPS',
      tracking_number: '1Z999AA1',
      notify: false,
    });
    assert.ok(quiet.ok && quiet.value.carrier === 'UPS' && quiet.value.notify === false);
    for (const body of [
      {},
      { tracking_number: '' },
      { tracking_number: '<script>' },
      { tracking_number: '1Z999AA1', carrier: 'x'.repeat(61) },
      { tracking_number: '1Z999AA1', notify: 'yes' },
      { tracking_number: '1Z999AA1', status: 'shipped' },
      null,
    ]) {
      assert.equal(parseTrackingUpdate(body).ok, false, JSON.stringify(body));
    }
  });

  it('notes must be text of 1–1000 characters and nothing else', () => {
    assert.deepEqual(parseOrderNote({ note: '  Gift wrap  ' }), {
      ok: true,
      value: { note: 'Gift wrap' },
    });
    for (const body of [{ note: '   ' }, { note: 'x'.repeat(1001) }, { note: 5 }, {}]) {
      const parsed = parseOrderNote(body);
      assert.ok(!parsed.ok && parsed.errors.note, JSON.stringify(body));
    }
    const extra = parseOrderNote({ note: 'ok', visible: true });
    assert.ok(!extra.ok && extra.errors._);
  });
});

describe('shipping email', () => {
  const ORDER = {
    id: 'a1b2c3d4-0000-4000-8000-000000000000',
    total: 58,
    shipping: 8,
    items: [{ product: { name: 'Throw' }, variant: '', quantity: 1, price: 50 }],
  };

  it('includes the tracking when there is one', () => {
    const { text } = composeOrderEmail('shipped', ORDER, { carrier: 'DHL', number: 'JD0002' });
    assert.match(text, /Tracking: DHL JD0002\n/);
    assert.match(
      composeOrderEmail('shipped', ORDER, { carrier: null, number: 'JD0002' }).text,
      /Tracking: JD0002/
    );
  });

  it('says nothing about tracking without one', () => {
    assert.doesNotMatch(composeOrderEmail('shipped', ORDER).text, /Tracking/);
  });
});
