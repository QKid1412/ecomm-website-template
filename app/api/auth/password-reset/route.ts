import { after } from 'next/server';

import { HttpError, readBody, route, text } from '@/app/lib/api';
import { normalizeEmail } from '@/app/lib/auth/identity';
import { requestPasswordReset } from '@/app/lib/auth/recovery';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';
import { validateEmail } from '@/app/lib/validation';

/** Always the same answer, sent before any lookup, so it reveals nothing about the email. */
export const POST = route(async (request: Request) => {
  await rateLimit('passwordResetIp', clientIp(request.headers));
  const email = normalizeEmail(text((await readBody(request)).email));
  if (!validateEmail(email) || email.length > 254) {
    throw new HttpError(400, 'A valid email is required');
  }
  await rateLimit('passwordResetAccount', email);

  after(() => requestPasswordReset(email).catch((e) => console.error('Password reset failed', e)));
  return Response.json({ ok: true }, { status: 202 });
});
