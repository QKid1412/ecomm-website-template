import { removeAdmin } from '@/app/db/queries/studio-team';
import { HttpError, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { isUuid } from '@/app/lib/validation';

type Context = { params: Promise<{ id: string }> };

/** Takes the administrator role away from an account; the account itself is kept. */
export const DELETE = route(async (_request: Request, context: Context) => {
  const admin = await requireAdminWrite();
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, 'Administrator not found');
  await removeAdmin(admin, id);
  return Response.json({ ok: true });
});
