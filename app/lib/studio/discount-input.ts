/** Validation for the studio's discount editor. Pure; known fields only; errors by field. */

import type { DiscountInput } from '@/app/db/queries/discounts';
import { DISCOUNT_KINDS, normalizeCode, type DiscountKind } from '../checkout/discounts';
import type { FieldErrors, Parsed } from './product-input';

const FIELDS = new Set([
  'code',
  'kind',
  'value',
  'minSubtotalCents',
  'startsAt',
  'endsAt',
  'maxRedemptions',
  'isActive',
]);

const MAX_CENTS = 10_000_000;

const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

function date(value: unknown, field: string, errors: FieldErrors): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'string' ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    errors[field] = 'A date and time, or empty';
    return null;
  }
  return parsed;
}

export function parseDiscountInput(body: unknown): Parsed<DiscountInput> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, errors: { _: 'Expected a discount' } };
  }
  const input = body as Record<string, unknown>;
  const errors: FieldErrors = {};
  const unknown = Object.keys(input).filter((key) => !FIELDS.has(key));
  if (unknown.length) errors._ = `Unknown field: ${unknown.join(', ')}`;

  const code = normalizeCode(input.code);
  if (!code) errors.code = '3–32 letters, numbers, hyphens or underscores';

  const kind = DISCOUNT_KINDS.includes(input.kind as DiscountKind)
    ? (input.kind as DiscountKind)
    : null;
  if (!kind) errors.kind = 'Percent or fixed amount';

  const value = input.value;
  if (kind === 'percent' && !isWhole(value, 1, 100)) errors.value = 'A whole percent, 1–100';
  if (kind === 'fixed' && !isWhole(value, 1, MAX_CENTS)) errors.value = 'An amount above zero';

  const minSubtotalCents = input.minSubtotalCents ?? 0;
  if (!isWhole(minSubtotalCents, 0, MAX_CENTS)) errors.minSubtotalCents = 'An amount, 0 or more';

  const maxRedemptions = input.maxRedemptions ?? null;
  if (maxRedemptions !== null && !isWhole(maxRedemptions, 1, 1_000_000)) {
    errors.maxRedemptions = 'A whole number above zero, or empty for no limit';
  }

  const startsAt = date(input.startsAt, 'startsAt', errors);
  const endsAt = date(input.endsAt, 'endsAt', errors);
  if (startsAt && endsAt && endsAt <= startsAt) errors.endsAt = 'Must be after the start';

  if (typeof input.isActive !== 'boolean') errors.isActive = 'On or off';

  if (Object.keys(errors).length || !code || !kind) return { ok: false, errors };
  return {
    ok: true,
    value: {
      code,
      kind,
      value: value as number,
      minSubtotalCents: minSubtotalCents as number,
      startsAt,
      endsAt,
      maxRedemptions: maxRedemptions as number | null,
      isActive: input.isActive as boolean,
    },
  };
}
