import { eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { profiles } from '@/app/db/schema';

/**
 * The store owner's first way in: the account whose email is OWNER_EMAIL becomes an admin the
 * first time it signs in, or confirms its email, with that address verified. Verification is what
 * makes this safe: someone who registers the owner's address with a password cannot confirm it.
 * More admins can be added with `npm run db:grant-admin`.
 */
export async function grantOwnerRole(userId: string) {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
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

/** For sign-in paths: never let the bootstrap block a sign-in. */
export async function tryGrantOwnerRole(userId: string) {
  try {
    await grantOwnerRole(userId);
  } catch (error) {
    console.error('Owner role grant failed', error);
  }
}
