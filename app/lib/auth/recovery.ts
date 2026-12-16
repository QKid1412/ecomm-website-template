import { eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { profiles, userCredentials } from '@/app/db/schema';
import { sendEmail } from '@/app/lib/email';
import { siteUrl } from '@/app/lib/site';

import { normalizeEmail } from './identity';
import { tryGrantOwnerRole } from './owner';
import { hashPassword } from './password';
import { consumeTokenCte, issueToken } from './tokens';

/** Sends a reset link if the email has a password account. Silent either way (no enumeration). */
export async function requestPasswordReset(email: string) {
  const [account] = await db
    .select({ id: profiles.id, email: profiles.email })
    .from(profiles)
    .innerJoin(userCredentials, eq(userCredentials.userId, profiles.id))
    .where(sql`lower(${profiles.email}) = ${normalizeEmail(email)}`);
  if (!account) return;

  const token = await issueToken(account.id, 'password_reset');
  await sendEmail({
    to: account.email,
    subject: 'Reset your password',
    text: `Choose a new password here (the link works once, for 30 minutes):\n\n${siteUrl()}/auth/reset?token=${token}\n\nIf you did not ask for this, ignore this email; your password is unchanged.`,
  });
}

/**
 * Consumes the token, sets the password, marks the email verified (the link proved it) and signs
 * out every existing session — in one statement. Returns false for a bad, used or expired token.
 */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const passwordHash = await hashPassword(password);
  const { rows } = await db.execute(sql`
    with consumed as (${consumeTokenCte(token, 'password_reset')}),
    updated as (
      update ${userCredentials} set password_hash = ${passwordHash}, updated_at = now()
      where user_id in (select user_id from consumed) returning user_id
    )
    update ${profiles}
    set sessions_valid_after = ${new Date().toISOString()}, email_verified_at = coalesce(email_verified_at, now())
    where id in (select user_id from updated)
    returning id`);
  return rows.length === 1;
}

export async function sendVerificationEmail(userId: string, email: string) {
  const token = await issueToken(userId, 'verify_email');
  await sendEmail({
    to: email,
    subject: 'Confirm your email address',
    text: `Confirm this address for your account:\n\n${siteUrl()}/auth/verify?token=${token}\n\nThe link works once, for 24 hours, while you are signed in to that account.\n\nIf you did not create an account, ignore this email. If you want an account with this address, use "Forgot your password?" on the sign-in page instead.`,
  });
}

/**
 * Confirms the email of `userId`, the signed-in account, with a token issued to that same account.
 * Never confirms an account the clicker is not signed in to: otherwise someone who signed up with
 * another person's address (the store owner's, say) could have that person confirm it for them,
 * and keep the password — and, for OWNER_EMAIL, the admin role.
 */
export async function verifyEmail(token: string, userId: string): Promise<boolean> {
  const { rows } = await db.execute(sql`
    with consumed as (${consumeTokenCte(token, 'verify_email', userId)})
    update ${profiles} set email_verified_at = coalesce(email_verified_at, now())
    where id in (select user_id from consumed)
    returning id`);
  if (rows.length !== 1) return false;
  await tryGrantOwnerRole(String(rows[0].id));
  return true;
}

/**
 * Every session signed in before now is refused from now on (all devices). The cutoff uses the
 * app clock, like the session's `authAt`, so database clock skew cannot misjudge either side.
 */
export async function revokeAllSessions(userId: string) {
  await db.update(profiles).set({ sessionsValidAfter: new Date() }).where(eq(profiles.id, userId));
}
