import { createContactMessage } from '@/app/db/queries/account';
import { HttpError, readBody, route, text } from '@/app/lib/api';
import { getSessionUser } from '@/app/lib/auth/server';
import { clientIp, rateLimit } from '@/app/lib/rate-limit';
import { validateEmail } from '@/app/lib/validation';

const escapeHtml = (input: string) =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/** Public contact and newsletter form; attributed to the signed-in user when there is one. */
export const POST = route(async (request: Request) => {
  await rateLimit('contact', clientIp(request.headers));
  const body = await readBody(request);
  const name = text(body.name);
  const email = text(body.email);
  const message = text(body.message);

  if (name.length < 2) throw new HttpError(400, 'Name is required');
  if (!validateEmail(email)) throw new HttpError(400, 'A valid email is required');
  if (message.length < 10) throw new HttpError(400, 'Message is too short');

  const user = await getSessionUser();
  await createContactMessage({
    userId: user?.id ?? null,
    name: escapeHtml(name.slice(0, 100)),
    email: email.slice(0, 255).toLowerCase(),
    message: escapeHtml(message.slice(0, 1000)),
  });
  return Response.json({ ok: true }, { status: 201 });
});
