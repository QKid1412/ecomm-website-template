/**
 * The client's IP address, for rate limits (pure; reads TRUST_PROXY from the environment).
 *
 * - Default (Vercel): the first `x-forwarded-for` entry. Vercel overwrites the header with the
 *   address it saw, so a client cannot forge it.
 * - Self-hosted behind your own proxies: set TRUST_PROXY to how many of them append to the header
 *   (1 for a single nginx or Caddy). The entry that many from the right is used, since anything to
 *   its left came from the client and could be forged.
 */
export function clientIp(headers: Headers, trustProxy = process.env.TRUST_PROXY): string {
  const forwarded = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const hops = Number(trustProxy);
  const ip =
    Number.isInteger(hops) && hops > 0
      ? forwarded[Math.max(forwarded.length - hops, 0)]
      : forwarded[0];
  return ip || headers.get('x-real-ip')?.trim() || 'unknown';
}

/** TRUST_PROXY, if set, must be a whole number of proxies (1–10). */
export const isTrustProxy = (value: string) => /^(10|[1-9])$/.test(value.trim());
