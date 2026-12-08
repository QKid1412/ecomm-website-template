import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';

import { db } from '@/app/db';

import { HttpError } from './api';

/**
 * Fixed-window rate limits stored in Neon (`rate_limits`). Keys are hashed, so no
 * IP or email is stored. Fails closed: if Neon is unreachable the request is refused.
 * Add a limit by adding an entry here.
 */
const RATE_LIMITS = {
  signInIp: { limit: 20, windowSeconds: 15 * 60 },
  signInAccount: { limit: 10, windowSeconds: 15 * 60 },
  signUp: { limit: 5, windowSeconds: 60 * 60 },
  passwordResetIp: { limit: 10, windowSeconds: 60 * 60 },
  passwordResetAccount: { limit: 3, windowSeconds: 60 * 60 },
  tokenConfirm: { limit: 20, windowSeconds: 15 * 60 },
  verifyResend: { limit: 3, windowSeconds: 60 * 60 },
  contact: { limit: 5, windowSeconds: 10 * 60 },
  checkout: { limit: 20, windowSeconds: 10 * 60 },
  discountCheck: { limit: 15, windowSeconds: 10 * 60 },
  orderCreate: { limit: 10, windowSeconds: 10 * 60 },
  adminWrite: { limit: 60, windowSeconds: 60 },
  ownerSetup: { limit: 5, windowSeconds: 60 * 60 },
  ownerSetupIp: { limit: 10, windowSeconds: 60 * 60 },
  accountWrite: { limit: 120, windowSeconds: 60 },
} as const;

type RateLimitName = keyof typeof RATE_LIMITS;

const disabled =
  process.env.RATE_LIMIT_DISABLED === 'true' && process.env.NODE_ENV !== 'production';

/** Counts one attempt. Throws if the counter cannot be read or written. */
export async function consumeRateLimit(name: RateLimitName, subject: string) {
  const { limit, windowSeconds } = RATE_LIMITS[name];
  if (disabled) return { allowed: true, retryAfterSeconds: 0 };

  const key = createHash('sha256').update(`${name}:${subject}`).digest('hex');
  const window = sql`make_interval(secs => ${windowSeconds})`;

  // Both CASEs see the pre-update row: an expired window restarts at 1, a live one increments.
  const { rows } = await db.execute<{ count: number; reset_in: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start <= now() - ${window} then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start <= now() - ${window} then now() else rate_limits.window_start end
    returning count, ceil(extract(epoch from (window_start + ${window} - now())))::int as reset_in
  `);

  if (Math.random() < 0.01) {
    await db.execute(sql`delete from rate_limits where window_start < now() - interval '1 day'`);
    await db.execute(sql`delete from revoked_sessions where expires_at < now()`);
  }

  return {
    allowed: Number(rows[0].count) <= limit,
    retryAfterSeconds: Math.max(1, Number(rows[0].reset_in) || windowSeconds),
  };
}

/** For routes: throws 429 over the limit, 503 if the limiter is unavailable. */
export async function rateLimit(name: RateLimitName, subject: string) {
  let result;
  try {
    result = await consumeRateLimit(name, subject);
  } catch {
    throw new HttpError(
      503,
      'Service temporarily unavailable. Please try again shortly.',
      undefined,
      {
        'Retry-After': '30',
      }
    );
  }
  if (!result.allowed) {
    throw new HttpError(429, 'Too many requests. Please wait a moment and try again.', undefined, {
      'Retry-After': String(result.retryAfterSeconds),
    });
  }
}

/** On Vercel the platform sets `x-forwarded-for`, overwriting any client value. */
export function clientIp(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}
