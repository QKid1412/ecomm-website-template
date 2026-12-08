import { saveDraftSettings } from '@/app/db/queries/settings';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseSettings } from '@/app/lib/settings';

/**
 * Stores a complete, validated settings document as the preview draft. Visitors never see it:
 * only a request in draft mode (switched on by /api/admin/preview) reads the draft.
 */
export const PUT = route(async (request: Request) => {
  await requireAdminWrite();
  const parsed = parseSettings(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  await saveDraftSettings(parsed.value);
  return Response.json({ ok: true });
});
