/**
 * Discount rules (pure). The browser only ever sends a code; whether it applies and how much it
 * takes off are decided here, on the server, from the stored rule.
 */

export const DISCOUNT_KINDS = ['percent', 'fixed'] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

export interface DiscountRule {
  id: string;
  code: string;
  kind: DiscountKind;
  /** percent: 1–100 · fixed: cents */
  value: number;
  minSubtotalCents: number;
  startsAt: Date | null;
  endsAt: Date | null;
  maxRedemptions: number | null;
  redemptions: number;
  /** Checkouts holding a use right now (see discount-reservations). */
  reserved: number;
  isActive: boolean;
}

const CODE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/** " spring-10 " → "SPRING-10"; null for anything that cannot be a code. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** One message for every unusable code, so codes cannot be probed one condition at a time. */
export const UNUSABLE = 'This code cannot be used for this order';

/** How much `rule` takes off `subtotalCents` now, or why it cannot be used. */
export function discountFor(
  rule: DiscountRule,
  subtotalCents: number,
  now = new Date()
): { ok: true; cents: number } | { ok: false; error: string } {
  const usable =
    rule.isActive &&
    (!rule.startsAt || rule.startsAt <= now) &&
    (!rule.endsAt || rule.endsAt > now) &&
    (rule.maxRedemptions === null || rule.redemptions + rule.reserved < rule.maxRedemptions);
  if (!usable) return { ok: false, error: UNUSABLE };
  if (subtotalCents < rule.minSubtotalCents) {
    return {
      ok: false,
      error: `This code needs an order of at least ${(rule.minSubtotalCents / 100).toFixed(2)}`,
    };
  }
  const cents =
    rule.kind === 'percent' ? Math.round((subtotalCents * rule.value) / 100) : rule.value;
  return { ok: true, cents: Math.min(cents, subtotalCents) };
}
