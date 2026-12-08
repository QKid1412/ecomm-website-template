import { saveSettings } from '@/app/db/queries/settings';
import { HttpError, readBody, route } from '@/app/lib/api';
import { requireAdminWrite } from '@/app/lib/auth/server';
import { parseSettings, settingsImages } from '@/app/lib/settings';
import { releaseImages } from '@/app/lib/studio/images';
import { refreshShop } from '@/app/lib/studio/refresh';

/** Replaces the store's settings with a complete, validated document. */
export const PUT = route(async (request: Request) => {
  const admin = await requireAdminWrite();
  const parsed = parseSettings(await readBody(request));
  if (!parsed.ok) throw new HttpError(400, 'Some fields need attention', { fields: parsed.errors });
  const before = await saveSettings(admin, parsed.value);
  // Images the settings no longer use are deleted, unless something else (or the draft) uses them.
  const kept = new Set(settingsImages(parsed.value));
  releaseImages(settingsImages(before).filter((url) => !kept.has(url)));
  refreshShop();
  return Response.json({ settings: parsed.value });
});
