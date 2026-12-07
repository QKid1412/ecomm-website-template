import './env';

import { eq, sql } from 'drizzle-orm';

import { hashPassword, MIN_PASSWORD_LENGTH } from '../lib/auth/password';
import { assertDevelopmentDatabase } from './dev-guard';
import { db } from './index';
import { profiles, roles, userCredentials, userRoles } from './schema';

/** Creates or resets real password accounts for development (passwords from .env.local). */
const TEST_USERS = [
  {
    email: 'test-user@store.local',
    fullName: 'Test User',
    passwordEnv: 'TEST_USER_PASSWORD',
    roles: [],
  },
  {
    email: 'admin@store.local',
    fullName: 'Store Admin',
    passwordEnv: 'TEST_ADMIN_PASSWORD',
    roles: ['admin'],
  },
];

async function main() {
  assertDevelopmentDatabase('create test users');

  for (const user of TEST_USERS) {
    const password = process.env[user.passwordEnv];
    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`${user.passwordEnv} must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }

    const [existing] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(sql`lower(${profiles.email}) = ${user.email}`);
    const userId = existing?.id ?? crypto.randomUUID();
    if (!existing) {
      await db.insert(profiles).values({ id: userId, email: user.email, fullName: user.fullName });
    }

    const passwordHash = await hashPassword(password);
    await db
      .insert(userCredentials)
      .values({ userId, passwordHash })
      .onConflictDoUpdate({
        target: userCredentials.userId,
        set: { passwordHash, updatedAt: new Date() },
      });

    for (const name of user.roles) {
      const [role] = await db.select().from(roles).where(eq(roles.name, name));
      if (!role) throw new Error(`Role "${name}" missing; run npm run db:seed first`);
      await db.insert(userRoles).values({ userId, roleId: role.id }).onConflictDoNothing();
    }

    console.log(`${existing ? 'reset  ' : 'created'} ${user.email}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
