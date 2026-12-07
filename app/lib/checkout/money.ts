/** Authoritative money is integer cents, parsed from numeric(10,2) strings without floating point. */

const DECIMAL = /^(\d{1,8})(?:\.(\d{1,2}))?$/;

/** "129.99" → 12999 */
export function toCents(value: string): number {
  const match = DECIMAL.exec(value.trim());
  if (!match) throw new Error(`Invalid money value: ${JSON.stringify(value)}`);
  const [, whole, fraction = ''] = match;
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** 12999 → "129.99" */
export function centsToDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error(`Invalid cents value: ${cents}`);
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}
