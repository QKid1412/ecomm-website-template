import { HttpError, readBody, route, text } from '@/app/lib/api';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/app/lib/auth/password';
import { resetPassword } from '@/app/lib/auth/recovery';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';

export const POST = route(async (request: Request) => {
  await rateLimit('tokenConfirm', clientIp(request.headers));
  const body = await readBody(request);
  const token = text(body.token);
  const password = typeof body.password === 'string' ? body.password : '';

  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (!token || !(await resetPassword(token, password))) {
    throw new HttpError(400, 'This link is invalid or has expired', { code: 'INVALID_TOKEN' });
  }
  return Response.json({ ok: true });
});
