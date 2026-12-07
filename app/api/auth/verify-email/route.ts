import { HttpError, readBody, route, text } from '@/app/lib/api';
import { verifyEmail } from '@/app/lib/auth/recovery';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';

export const POST = route(async (request: Request) => {
  await rateLimit('tokenConfirm', clientIp(request.headers));
  const token = text((await readBody(request)).token);
  if (!token || !(await verifyEmail(token))) {
    throw new HttpError(400, 'This link is invalid or has expired', { code: 'INVALID_TOKEN' });
  }
  return Response.json({ ok: true });
});
