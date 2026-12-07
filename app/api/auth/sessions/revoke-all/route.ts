import { route } from '@/app/lib/api';
import { revokeAllSessions } from '@/app/lib/auth/recovery';
import { requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';

/** Signs the account out everywhere, this browser included. */
export const POST = route(async () => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  await revokeAllSessions(user.id);
  return Response.json({ ok: true });
});
