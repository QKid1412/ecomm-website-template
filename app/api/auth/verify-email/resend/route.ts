import { ensureProfile } from '@/app/db/queries/account';
import { route } from '@/app/lib/api';
import { sendVerificationEmail } from '@/app/lib/auth/recovery';
import { requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';

export const POST = route(async () => {
  const user = await requireUser();
  await rateLimit('verifyResend', user.id);
  const profile = await ensureProfile(user.id, user.email);
  if (profile.email_verified) return Response.json({ alreadyVerified: true });

  await sendVerificationEmail(user.id, profile.email);
  return Response.json({ ok: true }, { status: 202 });
});
