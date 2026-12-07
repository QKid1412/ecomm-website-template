import { revalidatePath, revalidateTag } from 'next/cache';

import { CATALOGUE_TAG } from '@/app/db/queries/catalogue';
import { SETTINGS_TAG } from '@/app/db/queries/settings';

/**
 * Shop pages, the catalogue and the store settings are cached. After a studio change all are
 * refreshed at once, so what the studio saved is what customers see next: pages by path, the
 * catalogue API, sitemap and settings by their data-cache tags.
 */
export function refreshShop() {
  revalidateTag(SETTINGS_TAG);
  revalidateTag(CATALOGUE_TAG);
  revalidatePath('/', 'layout');
}
