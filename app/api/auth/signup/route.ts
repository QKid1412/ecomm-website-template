import { after } from 'next/server';

import { HttpError, readBody, route, text } from '@/app/lib/api';
import { createPasswordUser } from '@/app/lib/auth/identity';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/app/lib/auth/password';
import { sendVerificationEmail } from '@/app/lib/auth/recovery';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';
import { validateEmail } from '@/app/lib/validation';

/** Creates the account only; the browser then signs in through Auth.js like anyone else. */
export const POST = route(async (request: Request) => {
  await rateLimit('signUp', clientIp(request.headers));
  const body = await readBody(request);
  const email = text(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const fullName = text(body.full_name);

  if (!validateEmail(email) || email.length > 254)
    throw new HttpError(400, 'A valid email is required');
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (fullName.length > 200) throw new HttpError(400, 'Name is too long');

  const user = await createPasswordUser({ email, password, fullName: fullName || null });
  after(() =>
    sendVerificationEmail(user.id, user.email).catch((e) =>
      console.error('Verification email failed', e)
    )
  );
  return Response.json({ user: { id: user.id, email: user.email } }, { status: 201 });
});
