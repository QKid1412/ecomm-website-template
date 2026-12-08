import { inArray, sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, categories, productImages, products, storeSettings } from '@/app/db/schema';
import { HttpError } from '@/app/lib/api';
import {
  deleteImages,
  listManagedImages,
  managedKey,
  storageConfigured,
} from '@/app/lib/images/storage';
import { sweepOrphanImages } from '@/app/lib/studio/images';

import { referencedImageUrls, type Actor } from './studio';

/**
 * The media library: every image this environment has stored, with where each is used. Images
 * are added where they are used (the product editor, collections, Settings); here the owner sees
 * them all and removes those nothing uses. Callers must have checked requireAdmin().
 */

export interface MediaUse {
  label: string;
  href: string;
}

const SETTINGS_LABELS: Record<string, string> = {
  'brand.logo': 'Logo',
  'brand.favicon': 'Browser icon',
  'brand.shareImage': 'Share image',
  'hero.image': 'Home page: hero',
  'home.imageText.image': 'Home page: image and text',
};

/** Paths in a JSON document whose value is one of `urls`. */
function findUrls(
  value: unknown,
  urls: Set<string>,
  path = '',
  found = new Map<string, string[]>()
) {
  if (typeof value === 'string' && urls.has(value)) {
    found.set(value, [...(found.get(value) ?? []), path]);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => findUrls(item, urls, `${path}.${index}`, found));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      findUrls(item, urls, path ? `${path}.${key}` : key, found);
    }
  }
  return found;
}

async function mediaUsage(urls: string[]) {
  const uses = new Map<string, MediaUse[]>();
  if (urls.length === 0) return uses;
  const add = (url: string, use: MediaUse) => {
    const list = uses.get(url) ?? [];
    if (!list.some((existing) => existing.href === use.href && existing.label === use.label)) {
      uses.set(url, [...list, use]);
    }
  };
  const [gallery, primary, collections, [settings]] = await Promise.all([
    db
      .select({ url: productImages.imageUrl, id: products.id, name: products.name })
      .from(productImages)
      .innerJoin(products, sql`${products.id} = ${productImages.productId}`)
      .where(inArray(productImages.imageUrl, urls)),
    db
      .select({ url: products.imageUrl, id: products.id, name: products.name })
      .from(products)
      .where(inArray(products.imageUrl, urls)),
    db
      .select({ url: categories.image, name: categories.name })
      .from(categories)
      .where(inArray(categories.image, urls)),
    db
      .select({ settings: storeSettings.settings, draft: storeSettings.draft })
      .from(storeSettings)
      .where(sql`${storeSettings.id} = 1`),
  ]);
  for (const row of [...gallery, ...primary]) {
    add(row.url, { label: row.name, href: `/admin/products/${row.id}` });
  }
  for (const row of collections) {
    if (row.url) add(row.url, { label: `Collection: ${row.name}`, href: '/admin/categories' });
  }
  const wanted = new Set(urls);
  for (const [url, paths] of findUrls(settings?.settings, wanted)) {
    for (const path of paths) {
      add(url, { label: SETTINGS_LABELS[path] ?? 'Settings', href: '/admin/settings' });
    }
  }
  for (const [url] of findUrls(settings?.draft, wanted)) {
    if (!uses.has(url)) add(url, { label: 'Unsaved settings preview', href: '/admin/settings' });
  }
  return uses;
}

export type MediaKind = 'products' | 'categories' | 'store';

export async function listMedia() {
  if (!storageConfigured()) return null;
  const files = (await listManagedImages()).sort(
    (a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime()
  );
  const uses = await mediaUsage(files.map((file) => file.url));
  return files.map((file) => ({
    url: file.url,
    uploadedAt: file.uploadedAt.toISOString(),
    kind: (managedKey(file.url)?.split('/')[1] ?? 'store') as MediaKind,
    uses: uses.get(file.url) ?? [],
  }));
}

/** Deletes one stored image that nothing uses (settings drafts included), with its record. */
export async function deleteMedia(actor: Actor, url: string) {
  const key = managedKey(url);
  if (!key) throw new HttpError(404, 'Image not found');
  if ((await referencedImageUrls([url])).has(url)) {
    throw new HttpError(409, 'This image is in use; remove it where it is used first', {
      code: 'IN_USE',
    });
  }
  const fileId = key.split('/')[3].replace(/\.webp$/, '');
  await db.insert(adminEvents).values({
    actorId: actor.id,
    actorEmail: actor.email ?? '',
    action: 'media.delete',
    entityType: 'media',
    entityId: fileId,
    changes: { name: `${key.split('/')[1]} image` },
  });
  await deleteImages([url]);
}

/** The orphan sweep (unused images over a day old), recorded when it removed anything. */
export async function sweepMedia(actor: Actor) {
  const result = await sweepOrphanImages();
  if (result.removed > 0) {
    await db.insert(adminEvents).values({
      actorId: actor.id,
      actorEmail: actor.email ?? '',
      action: 'media.sweep',
      entityType: 'media',
      entityId: '00000000-0000-4000-8000-000000000000',
      changes: { name: `${result.removed} ${result.removed === 1 ? 'image' : 'images'}` },
    });
  }
  return result;
}
