import { eq, sql } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';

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

/** The store's settings (defaults until the studio saves some), cached until the next save. */
export const getSettings = unstable_cache(readSettings, ['store-settings'], {
  tags: [SETTINGS_TAG],
  revalidate: 3600,
});

/** Saves the whole document and records which sections changed, in one transaction. */
export async function saveSettings(
  actor: { id: string; email: string | null },
  settings: StoreSettings
) {
  const before = await readSettings();
  const changed = (Object.keys(settings) as (keyof StoreSettings)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(settings[key])
  );
  if (changed.length === 0) return;
  await db.batch([
    db
      .insert(storeSettings)
      .values({ id: 1, settings: settings as unknown as Record<string, unknown> })
      .onConflictDoUpdate({
        target: storeSettings.id,
        set: { settings: sql`excluded.settings`, updatedAt: new Date() },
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
}
