import { createHash, randomBytes } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { authTokens } from '@/app/db/schema';

export type TokenPurpose = 'password_reset' | 'verify_email';

const TTL_MINUTES: Record<TokenPurpose, number> = { password_reset: 30, verify_email: 24 * 60 };

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Issues a token (only its hash is stored) and retires earlier unused ones for the same purpose. */
export async function issueToken(userId: string, purpose: TokenPurpose): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.batch([
    db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(authTokens.userId, userId),
          eq(authTokens.purpose, purpose),
          isNull(authTokens.usedAt)
        )
      ),
    db.insert(authTokens).values({
      userId,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + TTL_MINUTES[purpose] * 60_000),
    }),
  ]);
  return token;
}

/**
 * SQL that marks a live token used and yields its user — one statement, so a token can be
 * consumed exactly once even under concurrent requests. Used as a CTE by callers.
 */
/** `userId`: only that account's token is consumed (anyone else's stays unused and valid). */
export const consumeTokenCte = (token: string, purpose: TokenPurpose, userId?: string) => sql`
  update ${authTokens} set used_at = now()
  where token_hash = ${hashToken(token)} and purpose = ${purpose}
    and used_at is null and expires_at > now()
    ${userId ? sql`and user_id = ${userId}` : sql``}
  returning user_id`;
