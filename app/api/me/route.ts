import { ensureProfile, PROFILE_FIELDS, updateProfile } from '@/app/db/queries/account';
import { readBody, route } from '@/app/lib/api';
import { getUserRoles, requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';

export const GET = route(async () => {
  const user = await requireUser();
  const [profile, roles] = await Promise.all([
    ensureProfile(user.id, user.email),
    getUserRoles(user.id),
  ]);
  return Response.json({
    user: { id: user.id, email: user.email },
    profile,
    roles,
    isAdmin: roles.includes('admin'),
  });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const body = await readBody(request);
  const update = Object.fromEntries(
    PROFILE_FIELDS.flatMap((f) => (typeof body[f] === 'string' ? [[f, body[f]]] : []))
  );
  return Response.json({ profile: await updateProfile(user.id, update) });
});
