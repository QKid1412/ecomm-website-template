import { eq, sql } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';
import { draftMode } from 'next/headers';

import { db } from '@/app/db';
import { adminEvents, storeSettings } from '@/app/db/schema';
import { withDefaults, type StoreSettings } from '@/app/lib/settings';

/** The data-cache tag on the settings read; saving clears it. */
export const SETTINGS_TAG = 'settings';

async function readSettings(): Promise<StoreSettings> {
  const [row] = await db
    .select({ settings: storeSettings.settings })
    .from(storeSettings)
    .where(eq(storeSettings.id, 1));
  return withDefaults(row?.settings);
}

/**
 * The store's published settings (defaults until the studio saves some), cached until the next
 * save. Prices, shipping and anything else the server decides always come from here.
 */
export const getSettings = unstable_cache(readSettings, ['store-settings'], {
  tags: [SETTINGS_TAG],
  revalidate: 3600,
});

/** Whether this request is an administrator's preview (Next.js draft mode, enabled in the studio). */
export async function isPreviewing() {
  try {
    return (await draftMode()).isEnabled;
  } catch {
    return false; // outside a request: a build, a script, or after the response
  }
}

/**
 * What the storefront shows: the published settings, or — in a studio preview only — the draft
 * being edited. Draft mode can only be switched on by an administrator (/api/admin/preview).
 */
export async function getStorefrontSettings(): Promise<StoreSettings> {
  if (await isPreviewing()) {
    const [row] = await db
      .select({ draft: storeSettings.draft })
      .from(storeSettings)
      .where(eq(storeSettings.id, 1));
    if (row?.draft) return withDefaults(row.draft);
  }
  return getSettings();
}

/** Stores the studio's unsaved settings for preview; the published settings are untouched. */
export async function saveDraftSettings(settings: StoreSettings) {
  const draft = settings as unknown as Record<string, unknown>;
  const live = (await readSettings()) as unknown as Record<string, unknown>;
  await db
    .insert(storeSettings)
    .values({ id: 1, settings: live, draft })
    .onConflictDoUpdate({ target: storeSettings.id, set: { draft } });
}

/** Every /media/… URL the published settings or the preview draft use. */
export async function settingsMediaUrls() {
  const [row] = await db
    .select({ settings: storeSettings.settings, draft: storeSettings.draft })
    .from(storeSettings)
    .where(eq(storeSettings.id, 1));
  const found = new Set<string>();
  for (const document of [row?.settings, row?.draft]) {
    for (const match of JSON.stringify(document ?? {}).match(/\/media\/[^"\\]+/g) ?? []) {
      found.add(match);
    }
  }
  return found;
}

/** Saves the whole document and records which sections changed, in one transaction. */
export async function saveSettings(
  actor: { id: string; email: string | null },
  settings: StoreSettings
) {
  const before = await readSettings();
  const changed = (Object.keys(settings) as (keyof StoreSettings)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(settings[key])
  );
  if (changed.length === 0) {
    await db.update(storeSettings).set({ draft: null }).where(eq(storeSettings.id, 1));
    return before;
  }
  await db.batch([
    db
      .insert(storeSettings)
      .values({ id: 1, settings: settings as unknown as Record<string, unknown> })
      .onConflictDoUpdate({
        target: storeSettings.id,
        set: { settings: sql`excluded.settings`, draft: null, updatedAt: new Date() },
      }),
    db.insert(adminEvents).values({
      actorId: actor.id,
      actorEmail: actor.email ?? '',
      action: 'settings.update',
      entityType: 'settings',
      entityId: '00000000-0000-4000-8000-000000000001',
      changes: { sections: changed },
    }),
  ]);
  return before;
}
