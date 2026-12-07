/** Fetch helpers for studio forms: JSON in, JSON out, field errors attached to thrown errors. */

export async function call(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    fields?: Record<string, string>;
  };
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), data);
  return data;
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const fieldErrors = (error: unknown): Record<string, string> =>
  (error as { fields?: Record<string, string> }).fields ?? { _: (error as Error).message };

/** "12.50" → 1250; null when it is not an amount. */
export function toCents(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export const fromCents = (cents: number) => (cents / 100).toFixed(2);
