/** Validation for the studio's order actions. Pure; known fields only; errors by field. */

import { isOrderStatus, type OrderStatus } from '../order-status';
import { isObject, unknownFields, type FieldErrors, type Parsed } from '../validation';

export interface OrderUpdate {
  status: OrderStatus;
  /** Only when shipping. */
  carrier: string | null;
  trackingNumber: string | null;
  /** Shipping emails the customer unless this is false; cancellations always email. */
  notify: boolean;
  /** Why, for the activity log (e.g. the customer asked to cancel). */
  reason: string | null;
}

const UPDATE_FIELDS = new Set(['status', 'carrier', 'tracking_number', 'notify', 'reason']);
export const MAX_CARRIER = 60;
export const MAX_REASON = 200;
export const MAX_NOTE = 1000;
/** Carrier tracking numbers: letters, digits, spaces and hyphens, 4–40 characters. */
const TRACKING = /^[A-Za-z0-9](?:[A-Za-z0-9 -]{2,38})[A-Za-z0-9]$/;

/** An optional string: trimmed, '' and null mean absent; anything else that is not a string is invalid. */
function optionalText(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  return value.trim() || null;
}

export function parseOrderUpdate(body: unknown): Parsed<OrderUpdate> {
  if (!isObject(body)) return { ok: false, errors: { _: 'Expected an order change' } };
  const errors: FieldErrors = {};
  const unknown = unknownFields(body, UPDATE_FIELDS);
  if (unknown) errors._ = unknown;

  const status = body.status;
  if (!isOrderStatus(status)) errors.status = 'Unknown status';
  const shipping = status === 'shipped';

  const carrier = optionalText(body.carrier);
  if (carrier === undefined || (carrier && carrier.length > MAX_CARRIER)) {
    errors.carrier = `Up to ${MAX_CARRIER} characters`;
  } else if (carrier && !shipping) {
    errors.carrier = 'Only when marking an order shipped';
  }

  const tracking = optionalText(body.tracking_number);
  if (tracking === undefined || (tracking && !TRACKING.test(tracking))) {
    errors.tracking_number = 'Letters, numbers, spaces and hyphens (4–40)';
  } else if (tracking && !shipping) {
    errors.tracking_number = 'Only when marking an order shipped';
  }
  if (shipping && carrier && !tracking && !errors.tracking_number) {
    errors.tracking_number = 'Add the tracking number for this carrier';
  }

  if (body.notify !== undefined && typeof body.notify !== 'boolean') {
    errors.notify = 'Yes or no';
  }

  const reason = optionalText(body.reason);
  if (reason === undefined || (reason && reason.length > MAX_REASON)) {
    errors.reason = `Up to ${MAX_REASON} characters`;
  } else if (status === 'refunded' && !reason) {
    errors.reason = 'Say why the order is being refunded, for the history';
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      status: status as OrderStatus,
      carrier: carrier ?? null,
      trackingNumber: tracking ?? null,
      notify: body.notify !== false,
      reason: reason ?? null,
    },
  };
}

export interface TrackingUpdate {
  carrier: string | null;
  trackingNumber: string;
  /** Emails the customer the new tracking unless this is false. */
  notify: boolean;
}

/** `{ carrier?, tracking_number, notify? }`: tracking added or corrected after shipping. */
export function parseTrackingUpdate(body: unknown): Parsed<TrackingUpdate> {
  if (!isObject(body)) return { ok: false, errors: { _: 'Expected tracking details' } };
  const errors: FieldErrors = {};
  const unknown = unknownFields(body, ['carrier', 'tracking_number', 'notify']);
  if (unknown) errors._ = unknown;

  const carrier = optionalText(body.carrier);
  if (carrier === undefined || (carrier && carrier.length > MAX_CARRIER)) {
    errors.carrier = `Up to ${MAX_CARRIER} characters`;
  }
  const tracking = optionalText(body.tracking_number);
  if (!tracking || !TRACKING.test(tracking)) {
    errors.tracking_number = 'Letters, numbers, spaces and hyphens (4–40)';
  }
  if (body.notify !== undefined && typeof body.notify !== 'boolean') {
    errors.notify = 'Yes or no';
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { carrier: carrier ?? null, trackingNumber: tracking!, notify: body.notify !== false },
  };
}

export function parseOrderNote(body: unknown): Parsed<{ note: string }> {
  if (!isObject(body)) return { ok: false, errors: { _: 'Expected a note' } };
  const errors: FieldErrors = {};
  const unknown = unknownFields(body, ['note']);
  if (unknown) errors._ = unknown;
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (!note || note.length > MAX_NOTE) errors.note = `A note of up to ${MAX_NOTE} characters`;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { note } };
}
