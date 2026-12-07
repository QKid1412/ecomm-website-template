import { saveSettings } from '@/app/db/queries/settings';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseSettings } from '@/app/lib/settings';
import { refreshShop } from '@/app/lib/studio/refresh';

/** Replaces the store's settings with a complete, validated document. */
export const PUT = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseSettings(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  await saveSettings(admin, parsed.value);
  refreshShop();
  return Response.json({ settings: parsed.value });
});
