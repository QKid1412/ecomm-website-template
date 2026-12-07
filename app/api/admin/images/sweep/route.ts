import { route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { sweepOrphanImages } from '@/app/lib/studio/images';

/** Deletes stored images nothing references and that are over a day old (interrupted uploads). */
export const POST = route(async () => {
  await requireAdminWrite();
  return Response.json(await sweepOrphanImages());
});
