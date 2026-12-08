import { HttpError, readBody, route } from '@/app/lib/api';
import { claimOwnerWithToken, ownerSetupConfigured, setupTokenMatches } from '@/app/lib/auth/owner';
import { requireUser } from '@/app/lib/auth/server';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';

/**
 * `{ token }`: makes the signed-in account the store's admin if the token is OWNER_SETUP_TOKEN
 * and nobody is an admin yet. Off (404) unless OWNER_SETUP_TOKEN is set; rate-limited per
 * account and per IP.
 */
export const POST = route(async (request: Request) => {
  const user = await requireUser();
  if (!ownerSetupConfigured()) throw new HttpError(404, 'Not found');
  await rateLimit('ownerSetup', user.id);
  await rateLimit('ownerSetupIp', clientIp(request.headers));

  const body = await readBody(request);
  if (Object.keys(body).length !== 1 || typeof body.token !== 'string' || body.token.length > 200) {
    throw new HttpError(400, 'Expected { token }');
  }
  if (!setupTokenMatches(body.token)) throw new HttpError(403, 'That setup code is not right');
  if (!(await claimOwnerWithToken(user.id, user.email ?? null))) {
    throw new HttpError(409, 'This store already has an administrator', { code: 'HAS_ADMIN' });
  }
  return Response.json({ ok: true });
});
