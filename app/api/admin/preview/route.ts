import { draftMode } from 'next/headers';

import { route } from '@/app/lib/api';
import { requireAdmin } from '@/app/lib/auth/server';

/** A path on this site to open, or the home page. */
function target(request: Request) {
  const path = new URL(request.url).searchParams.get('path') ?? '/';
  return /^\/(?![/\\])[^\s]*$/.test(path) ? path : '/';
}

/** A redirect whose headers stay open, so the draft-mode cookie can be added to it. */
const go = (path: string) => new Response(null, { status: 303, headers: { location: path } });

/**
 * GET: switches this browser into preview (Next.js draft mode), in which the storefront shows the
 * settings draft saved from the studio, then opens `path`. Administrators only.
 * GET ?exit=1: leaves preview and returns to the studio settings.
 */
export const GET = route(async (request: Request) => {
  const exit = new URL(request.url).searchParams.get('exit') === '1';
  const mode = await draftMode();
  if (exit) {
    mode.disable();
    return go('/admin/settings');
  }
  await requireAdmin();
  mode.enable();
  return go(target(request));
});
