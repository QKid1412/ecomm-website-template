import { ensureProfile } from '@/app/db/queries/account';
import { HttpError, route } from '@/app/lib/api';
import { sendVerificationEmail } from '@/app/lib/auth/recovery';
import { requireUser } from '@/app/lib/auth/server';
import { EmailDeliveryError } from '@/app/lib/email';
import { rateLimit } from '@/app/lib/rate-limit';

export const POST = route(async () => {
  const user = await requireUser();
  await rateLimit('verifyResend', user.id);
  const profile = await ensureProfile(user.id, user.email);
  if (profile.email_verified) return Response.json({ alreadyVerified: true });

  try {
    await sendVerificationEmail(user.id, profile.email);
  } catch (error) {
    if (!(error instanceof EmailDeliveryError)) throw error;
    console.error('Confirmation email not sent:', error.message);
    throw new HttpError(
      503,
      'We could not send the email just now. Please try again later, or contact us if it keeps happening.'
    );
  }
  return Response.json({ ok: true }, { status: 202 });
});
