import { eq, sql } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';

import { db } from '@/app/db';
import { profiles, revokedSessions, roles, userRoles } from '@/app/db/schema';

import { HttpError } from '../api';
import { rateLimit } from '../rate-limit';
import { auth } from './auth';

/** The only place server code learns who a request is. Fails closed. */

interface SessionUser {
  id: string;
  email: string | null;
}

/** The signed-in user, or null: the profile must exist and the session must not be revoked. */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const sessionId = session?.sid;
    if (!userId || !sessionId) return null;

    const [profile] = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        revoked: sql<boolean>`exists (select 1 from ${revokedSessions} where ${revokedSessions.sessionId} = ${sessionId})`,
        validAfter: profiles.sessionsValidAfter,
      })
      .from(profiles)
      .where(eq(profiles.id, userId));

    if (!profile || profile.revoked) return null;
    // Sign out everywhere / password reset: sessions from before that moment are refused.
    if (profile.validAfter && (session.authAt ?? 0) < profile.validAfter.getTime()) return null;
    return { id: profile.id, email: profile.email };
  } catch {
    return null;
  }
}

export async function getUserRoles(userId: string): Promise<string[]> {
  const rows = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));
  return rows.map((row) => row.name);
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, 'Authentication required');
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!(await getUserRoles(user.id)).includes('admin')) {
    throw new HttpError(403, 'Administrator role required');
  }
  return user;
}

/** For studio mutations: an administrator, counted against the admin write limit. */
export async function requireAdminWrite(): Promise<SessionUser> {
  const admin = await requireAdmin();
  await rateLimit('adminWrite', admin.id);
  return admin;
}

/**
 * For studio pages (server components), called by every page and not only the layout, since
 * layouts are not re-run on client navigation. Visitors sign in; customers get a plain 404.
 */
export async function requireAdminPage(path = '/admin'): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/auth?redirectTo=${encodeURIComponent(path)}`);
  if (!(await getUserRoles(user.id)).includes('admin')) notFound();
  return user;
}
