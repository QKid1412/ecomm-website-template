/**
 * A checkout's prices, discount and stock check are fixed when its PaymentIntent is created.
 * They are honoured for this long; a payment made later (a kept client secret confirmed after a
 * sale ended or a code was switched off) is refunded instead of recorded. Shared with the
 * browser, which starts a fresh payment well before this.
 */
export const CHECKOUT_TTL_SECONDS = 60 * 60;

/** The checkout page sends the shopper back to start a new payment after this long. */
export const CLIENT_CHECKOUT_TTL_MS = 45 * 60 * 1000;

/**
 * Both times are Stripe's (PaymentIntent and charge `created`, in seconds), so a webhook delivered
 * late never turns a timely payment into a refund.
 */
export function paidTooLate(startedAt: number, paidAt: number | null): boolean {
  return paidAt !== null && paidAt - startedAt > CHECKOUT_TTL_SECONDS;
}
