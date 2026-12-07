/**
 * The store's currency (ISO 4217). Set once per deployment; prices are stored as plain amounts in
 * it. Two-decimal currencies only (USD, EUR, GBP, CAD, AUD …): amounts are handled as cents.
 */
export const STORE_CURRENCY = (process.env.NEXT_PUBLIC_STORE_CURRENCY || 'USD').toUpperCase();

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: STORE_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Single source of truth for money on the storefront. */
export function formatPrice(value: number | null | undefined): string {
  return priceFormatter.format(Number(value) || 0);
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormatter.format(date);
}

/** "3 products" / "1 product" — used for collection counts and cart summaries. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short',
});

/** "Oct 31, 2026, 4:05 PM UTC" — for activity logs, where the time matters. */
export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateTimeFormatter.format(date);
}
