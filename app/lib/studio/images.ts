import { after } from 'next/server';

import { referencedImageUrls } from '@/app/db/queries/studio';
import { HttpError } from '@/app/lib/api';
import { MAX_UPLOAD_BYTES, prepareImage } from '@/app/lib/images/prepare';
import {
  deleteImages,
  isManagedImage,
  listManagedImages,
  storageConfigured,
  storeImage,
  type ImageRole,
} from '@/app/lib/images/storage';

/** How long an unreferenced file may exist before the sweep removes it (an upload in flight). */
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Reads the multipart field `file`, validates and re-encodes it, then stores it. Nothing is
 * stored unless the image is valid; the caller records it in the database.
 */
export async function receiveImage(
  request: Request,
  role: ImageRole,
  ownerId: string,
  options: { minDimension?: number } = {}
) {
  // Refuse obvious oversize before reading the body.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) {
    throw new HttpError(413, 'Images can be at most 4 MB', { fields: { file: 'At most 4 MB' } });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    throw new HttpError(400, 'Choose an image to upload', { fields: { file: 'Required' } });
  }
  const prepared = await prepareImage(Buffer.from(await file.arrayBuffer()), options);
  if (!prepared.ok) {
    throw new HttpError(400, prepared.error, { fields: { file: prepared.error } });
  }
  if (!storageConfigured()) {
    throw new HttpError(503, 'Image storage is not configured (R2_* or LOCAL_MEDIA_DIR)', {
      code: 'STORAGE_UNAVAILABLE',
    });
  }
  const url = await storeImage(role, ownerId, prepared.body);
  return { url, width: prepared.width, height: prepared.height, form: form! };
}

/** Runs the database write for a just-stored file; if it fails, the file is deleted again. */
export async function recordStoredImage<T>(url: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    await deleteImages([url]);
    throw error;
  }
}

/**
 * After the response: deletes the given files that this app stored and nothing references any
 * more. Files shared with another product or collection, and repository images, are kept.
 */
export function releaseImages(urls: (string | null | undefined)[]) {
  const candidates = [
    ...new Set(urls.filter((url): url is string => !!url && isManagedImage(url))),
  ];
  if (candidates.length === 0) return;
  after(async () => {
    try {
      const referenced = await referencedImageUrls(candidates);
      await deleteImages(candidates.filter((url) => !referenced.has(url)));
    } catch (error) {
      console.error('Image cleanup failed', error);
    }
  });
}

/**
 * Removes stored files that nothing references and that are older than a day (left behind by an
 * interrupted upload). Only this environment's files are listed, so production is never touched
 * from development.
 */
export async function sweepOrphanImages() {
  if (!storageConfigured()) {
    throw new HttpError(503, 'Image storage is not configured (R2_* or LOCAL_MEDIA_DIR)', {
      code: 'STORAGE_UNAVAILABLE',
    });
  }
  const files = await listManagedImages();
  const old = files
    .filter((file) => Date.now() - file.uploadedAt.getTime() > ORPHAN_GRACE_MS)
    .map((file) => file.url);
  const referenced = await referencedImageUrls(old);
  const orphans = old.filter((url) => !referenced.has(url));
  await deleteImages(orphans);
  return { stored: files.length, removed: orphans.length };
}
