import { sweepMedia } from '@/app/db/queries/studio-media';
import { route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';

/** Deletes stored images nothing references and that are over a day old (interrupted uploads). */
export const POST = route(async () => {
  const admin = await requireAdminWrite();
  return Response.json(await sweepMedia(admin));
});
