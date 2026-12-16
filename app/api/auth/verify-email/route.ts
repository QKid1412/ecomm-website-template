import { HttpError, readBody, route, text } from '@/app/lib/api';
import { verifyEmail } from '@/app/lib/auth/recovery';
import { getSessionUser } from '@/app/lib/auth/server';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';

export const POST = route(async (request: Request) => {
  await rateLimit('tokenConfirm', clientIp(request.headers));
  const token = text((await readBody(request)).token);
  const user = await getSessionUser();
  if (!user) {
    throw new HttpError(401, 'Sign in to the account this link was sent for', {
      code: 'SIGN_IN_REQUIRED',
    });
  }
  if (!token || !(await verifyEmail(token, user.id))) {
    throw new HttpError(400, 'This link is invalid, has expired, or is for another account', {
      code: 'INVALID_TOKEN',
    });
  }
  return Response.json({ ok: true });
});
