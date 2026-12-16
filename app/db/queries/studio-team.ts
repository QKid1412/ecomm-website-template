import { sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, profiles, roles, userRoles } from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';
import { ownerEmail } from '@/app/lib/auth/owner';

/** The studio's Team page: who is an administrator. Callers must have checked requireAdmin*(). */

export interface TeamMember {
  id: string;
  email: string;
  name: string | null;
  adminSince: string;
  /** The account named by OWNER_EMAIL: made an administrator at sign-in, so not removable here. */
  isOwner: boolean;
}

type Actor = { id: string; email: string | null };

export async function listTeam(): Promise<TeamMember[]> {
  const { rows } = await db.execute<{
    id: string;
    email: string;
    name: string | null;
    admin_since: string;
  }>(sql`
    select p.id, p.email, p.full_name as name, ur.created_at as admin_since
    from ${userRoles} ur
    join ${roles} r on r.id = ur.role_id and r.name = 'admin'
    join ${profiles} p on p.id = ur.user_id
    order by ur.created_at, p.email`);
  const owner = ownerEmail();
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    adminSince: new Date(row.admin_since).toISOString(),
    isOwner: owner !== null && row.email.toLowerCase() === owner,
  }));
}

const fieldError = (status: number, message: string) =>
  new HttpError(status, 'Some fields need attention', { fields: { email: message } });

/**
 * Makes an existing account with a confirmed email an administrator, and records who did it in
 * the same statement. Confirmation is required so an address nobody has proven they own cannot
 * be given studio access.
 */
export async function addAdmin(actor: Actor, email: string): Promise<void> {
  const [profile] = await db
    .select({ id: profiles.id, email: profiles.email, verifiedAt: profiles.emailVerifiedAt })
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${email}`);
  if (!profile) {
    throw fieldError(404, 'No account uses this email. Ask them to create one first.');
  }
  if (!profile.verifiedAt) {
    throw fieldError(409, 'This account has not confirmed its email yet.');
  }

  const { rows } = await db.execute(sql`
    with granted as (
      insert into ${userRoles} (user_id, role_id)
      select p.id, r.id from ${profiles} p, ${roles} r
      where p.id = ${profile.id} and p.email_verified_at is not null and r.name = 'admin'
      on conflict (user_id, role_id) do nothing
      returning user_id
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, 'team.add', 'user', granted.user_id,
        jsonb_build_object('email', ${profile.email}::text)
      from granted
      returning id
    )
    select user_id from granted`);
  if (rows.length === 0) throw fieldError(409, 'This account is already an administrator.');
}

/**
 * Takes the administrator role away, effective on that person's next request (roles are read
 * from the database every time). Nobody removes themselves, so the studio always keeps at least
 * one administrator, and the OWNER_EMAIL account is left alone: it would be made an
 * administrator again at its next sign-in.
 */
export async function removeAdmin(actor: Actor, userId: string): Promise<void> {
  if (userId === actor.id) {
    throw new HttpError(409, 'You cannot remove yourself. Ask another administrator.');
  }
  const [profile] = await db
    .select({ email: profiles.email })
    .from(profiles)
    .where(sql`${profiles.id} = ${userId}`);
  if (!profile) throw new HttpError(404, 'Administrator not found');
  const owner = ownerEmail();
  if (owner && profile.email.toLowerCase() === owner) {
    throw new HttpError(
      409,
      'This is the owner set by OWNER_EMAIL. Change OWNER_EMAIL in the hosting settings first.'
    );
  }

  const { rows } = await db.execute(sql`
    with removed as (
      delete from ${userRoles} ur
      using ${roles} r
      where ur.role_id = r.id and r.name = 'admin' and ur.user_id = ${userId}
        -- The actor must still be an administrator, re-checked under a lock on their own role:
        -- two admins removing each other at the same moment cannot both succeed (one waits and
        -- then finds its own role gone, or Postgres aborts one as a deadlock).
        and exists (
          select 1 from ${userRoles} mine
          where mine.user_id = ${actor.id} and mine.role_id = r.id
          for share
        )
      returning ur.user_id
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, 'team.remove', 'user', removed.user_id,
        jsonb_build_object('email', ${profile.email}::text)
      from removed
      returning id
    )
    select user_id from removed`);
  if (rows.length === 0) throw new HttpError(404, 'Administrator not found');
}
