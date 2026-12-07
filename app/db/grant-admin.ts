import './env';

import { and, eq, sql } from 'drizzle-orm';

import { db } from './index';
import { profiles, roles, userRoles } from './schema';

/** Usage: npm run db:grant-admin -- <email> [--revoke] */
async function main() {
  const args = process.argv.slice(2);
  const email = args
    .find((arg) => !arg.startsWith('--'))
    ?.trim()
    .toLowerCase();
  if (!email) throw new Error('Usage: npm run db:grant-admin -- <email> [--revoke]');

  const [profile] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${email}`);
  if (!profile) throw new Error(`No account for ${email}; sign up first`);

  const [role] = await db.select().from(roles).where(eq(roles.name, 'admin'));
  if (!role) throw new Error('Role "admin" missing; run npm run db:seed first');

  if (args.includes('--revoke')) {
    await db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, profile.id), eq(userRoles.roleId, role.id)));
    console.log(`admin revoked from ${email}`);
  } else {
    await db
      .insert(userRoles)
      .values({ userId: profile.id, roleId: role.id })
      .onConflictDoNothing();
    console.log(`admin granted to ${email}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
