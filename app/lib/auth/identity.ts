import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { ensureProfile } from '@/app/db/queries/account';
import { authAccounts, profiles, userCredentials } from '@/app/db/schema';

import { HttpError } from '../api';
import { hashPassword, verifyPassword } from './password';

/**
 * Identity storage. `profiles.id` is the session subject for every sign-in method:
 * passwords live in `user_credentials`, Google links in `auth_accounts`.
 */

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

async function findProfileByEmail(email: string) {
  const [row] = await db
    .select({ id: profiles.id, emailVerifiedAt: profiles.emailVerifiedAt })
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${normalizeEmail(email)}`);
  return row ?? null;
}

const emailInUse = () => new HttpError(409, 'An account with this email already exists');

/** Profile and credential are written in one batch, so no profile is left without a password. */
export async function createPasswordUser(input: {
  email: string;
  password: string;
  fullName: string | null;
}) {
  const email = normalizeEmail(input.email);
  if (await findProfileByEmail(email)) throw emailInUse();

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(input.password);
  try {
    await db.batch([
      db.insert(profiles).values({ id, email, fullName: input.fullName }),
      db.insert(userCredentials).values({ userId: id, passwordHash }),
    ]);
  } catch (error) {
    if (await findProfileByEmail(email)) throw emailInUse(); // concurrent sign-up won
    throw error;
  }
  return { id, email };
}

let dummyHash: Promise<string> | undefined;

export async function verifyPasswordUser(email: string, password: string) {
  const [row] = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      name: profiles.fullName,
      image: profiles.avatarUrl,
      passwordHash: userCredentials.passwordHash,
    })
    .from(profiles)
    .innerJoin(userCredentials, eq(userCredentials.userId, profiles.id))
    .where(sql`lower(${profiles.email}) = ${normalizeEmail(email)}`);

  if (!row) {
    // Same scrypt cost as a real check, so timing does not reveal whether the account exists.
    await verifyPassword(password, await (dummyHash ??= hashPassword(crypto.randomUUID())));
    return null;
  }
  if (!(await verifyPassword(password, row.passwordHash))) return null;
  return { id: row.id, email: row.email, name: row.name, image: row.image };
}

export async function findOAuthUserId(provider: string, providerAccountId: string) {
  const [row] = await db
    .select({ userId: authAccounts.userId })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.provider, provider),
        eq(authAccounts.providerAccountId, providerAccountId)
      )
    );
  return row?.userId ?? null;
}

/**
 * Maps an OAuth sign-in to a profile: a linked account signs in as its profile; otherwise a
 * profile with the same provider-verified email is linked, unless it has a password and an
 * unverified email (linking would hand whoever registered it the real owner's account);
 * otherwise a new, verified profile is provisioned.
 */
export async function resolveOAuthUser(input: {
  provider: string;
  providerAccountId: string;
  email: string | null | undefined;
  emailVerified: boolean;
  name: string | null | undefined;
  image: string | null | undefined;
}): Promise<
  { ok: true; userId: string } | { ok: false; reason: 'EmailUnverified' | 'EmailInUse' }
> {
  const linked = await findOAuthUserId(input.provider, input.providerAccountId);
  if (linked) return { ok: true, userId: linked };
  if (!input.email || !input.emailVerified) return { ok: false, reason: 'EmailUnverified' };

  const email = normalizeEmail(input.email);
  const existing = await findProfileByEmail(email);
  let userId: string;
  if (existing) {
    const [credential] = await db
      .select({ userId: userCredentials.userId })
      .from(userCredentials)
      .where(eq(userCredentials.userId, existing.id));
    if (credential && !existing.emailVerifiedAt) return { ok: false, reason: 'EmailInUse' };
    userId = existing.id;
  } else {
    userId = crypto.randomUUID();
    await ensureProfile(userId, email, {
      fullName: input.name ?? null,
      emailVerifiedAt: new Date(),
      avatarUrl: input.image ?? null,
    });
  }

  await db
    .insert(authAccounts)
    .values({ userId, provider: input.provider, providerAccountId: input.providerAccountId })
    .onConflictDoNothing();

  // Re-read: a concurrent first sign-in may have linked the account first.
  const resolved = await findOAuthUserId(input.provider, input.providerAccountId);
  return resolved ? { ok: true, userId: resolved } : { ok: false, reason: 'EmailInUse' };
}
