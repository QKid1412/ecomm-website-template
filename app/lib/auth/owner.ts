import { createHash, timingSafeEqual } from 'node:crypto';

import { eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { profiles } from '@/app/db/schema';

/** OWNER_EMAIL, trimmed and lower-cased; null when unset. */
export function ownerEmail(): string | null {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() || null;
}

/**
 * The store owner's first way in: the account whose email is OWNER_EMAIL becomes an admin the
 * first time it signs in, or confirms its email, with that address verified. Verification is what
 * makes this safe: someone who registers the owner's address with a password cannot confirm it.
 * More admins are added on the studio's Team page, or with `npm run db:grant-admin`.
 */
export async function grantOwnerRole(userId: string) {
  const owner = ownerEmail();
  if (!owner) return;

  const [profile] = await db
    .select({ email: profiles.email, verifiedAt: profiles.emailVerifiedAt })
    .from(profiles)
    .where(eq(profiles.id, userId));
  if (!profile?.verifiedAt || profile.email?.trim().toLowerCase() !== owner) return;

  // The admin role may not exist yet on a fresh production database (migrations only).
  await db.execute(sql`
    with role as (
      insert into roles (name, description) values ('admin', 'Store administrator')
      on conflict (name) do update set name = excluded.name
      returning id
    )
    insert into user_roles (user_id, role_id)
    select ${userId}::uuid, role.id from role
    on conflict (user_id, role_id) do nothing
  `);
}

/** Whether the setup-code fallback is switched on (OWNER_SETUP_TOKEN, 24 characters or more). */
export const ownerSetupConfigured = () => (process.env.OWNER_SETUP_TOKEN?.trim().length ?? 0) >= 24;

/** Whether any account has the admin role. */
export async function hasAdmin() {
  const { rows } = await db.execute<{ found: boolean }>(sql`
    select exists (
      select 1 from user_roles ur join roles r on r.id = ur.role_id where r.name = 'admin'
    ) as found`);
  return Boolean(rows[0]?.found);
}

/** Compares a candidate with OWNER_SETUP_TOKEN in constant time (both hashed first). */
export function setupTokenMatches(candidate: string) {
  const token = process.env.OWNER_SETUP_TOKEN?.trim() ?? '';
  if (token.length < 24) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(candidate.trim()), digest(token));
}

/**
 * The fallback when the owner's email cannot be verified yet (for example, Resend's test sender
 * only reaches the Resend account's own address): a signed-in account that presents
 * OWNER_SETUP_TOKEN becomes the admin — only while the store has no admin at all. The grant and
 * its activity record are one statement. Returns false if an admin already exists.
 */
export async function claimOwnerWithToken(userId: string, email: string | null) {
  const { rows } = await db.execute<{ claimed: number }>(sql`
    with role as (
      insert into roles (name, description) values ('admin', 'Store administrator')
      on conflict (name) do update set name = excluded.name
      returning id
    ),
    claimed as (
      insert into user_roles (user_id, role_id)
      select ${userId}::uuid, role.id from role
      where not exists (
        select 1 from user_roles ur join roles r on r.id = ur.role_id where r.name = 'admin'
      )
      on conflict (user_id, role_id) do nothing
      returning user_id
    ),
    logged as (
      insert into admin_events (actor_id, actor_email, action, entity_type, entity_id, changes)
      select user_id, ${email ?? ''}, 'owner.claim', 'profile', user_id,
        '{"method": "setup code"}'::jsonb
      from claimed
      returning id
    )
    select (select count(*) from claimed)::int as claimed, (select count(*) from logged)::int as logged`);
  return Number(rows[0]?.claimed ?? 0) === 1;
}

/** For sign-in paths: never let the bootstrap block a sign-in. */
export async function tryGrantOwnerRole(userId: string) {
  try {
    await grantOwnerRole(userId);
  } catch (error) {
    console.error('Owner role grant failed', error);
  }
}
