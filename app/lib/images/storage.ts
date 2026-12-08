import fs from 'node:fs/promises';
import path from 'node:path';

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

/**
 * Image storage. In production: a private Cloudflare R2 bucket (vibe-deploy creates it and sets
 * R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME). Files are served by this
 * app at /media/<key> (app/media/[...key]/route.ts), so the bucket never needs public access.
 * For local development without R2, LOCAL_MEDIA_DIR keeps files on disk; it is refused on Vercel,
 * whose filesystem does not keep them.
 *
 * Keys are `<environment>/<role>/<owner id>/<random>.webp`: the environment segment means
 * development can never list or delete production files, even with a shared bucket. Only keys of
 * this shape are ever deleted: never the repository's /public images.
 */

/** products and categories: owned by that row; store: the store's own images (Settings). */
export type ImageRole = 'products' | 'categories' | 'store';

/** The owner segment of the store's own images. */
export const STORE_OWNER_ID = '00000000-0000-4000-8000-000000000001';

const ENVIRONMENT = process.env.VERCEL_ENV ?? 'development';
const KEY = /^[a-z]+\/(products|categories|store)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;
export const MEDIA_PREFIX = '/media/';

const r2 = () => {
  const { R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
  if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) return null;
  return {
    bucket: R2_BUCKET_NAME,
    client: new S3Client({
      region: 'auto',
      endpoint: R2_ENDPOINT,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    }),
  };
};

const localDir = () =>
  process.env.LOCAL_MEDIA_DIR && !process.env.VERCEL
    ? path.resolve(process.env.LOCAL_MEDIA_DIR)
    : null;

export const storageConfigured = () => Boolean(r2() || localDir());

/** A key from a /media URL, or null if this app did not store it (or it is another environment's). */
export function managedKey(url: string): string | null {
  if (!url.startsWith(MEDIA_PREFIX)) return null;
  const key = url.slice(MEDIA_PREFIX.length);
  return KEY.test(key) && key.startsWith(`${ENVIRONMENT}/`) ? key : null;
}

export const isManagedImage = (url: string) => managedKey(url) !== null;

/** Whether `key` is a well-formed stored-image key (any environment), for the media route. */
export const isImageKey = (key: string) => KEY.test(key);

/** Stores a prepared WebP under a fresh, unguessable name; returns its URL on this site. */
export async function storeImage(role: ImageRole, ownerId: string, body: Buffer) {
  const key = `${ENVIRONMENT}/${role}/${ownerId}/${crypto.randomUUID()}.webp`;
  const bucket = r2();
  if (bucket) {
    await bucket.client.send(
      new PutObjectCommand({
        Bucket: bucket.bucket,
        Key: key,
        Body: body,
        ContentType: 'image/webp',
      })
    );
  } else {
    const dir = localDir();
    if (!dir) throw new Error('Image storage is not configured');
    const file = path.join(dir, key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }
  return `${MEDIA_PREFIX}${key}`;
}

/** The bytes of a stored image, or null. */
export async function readImage(key: string): Promise<Uint8Array | null> {
  if (!isImageKey(key)) return null;
  const bucket = r2();
  if (bucket) {
    try {
      const object = await bucket.client.send(
        new GetObjectCommand({ Bucket: bucket.bucket, Key: key })
      );
      return object.Body ? await object.Body.transformToByteArray() : null;
    } catch (error) {
      if ((error as { name?: string }).name === 'NoSuchKey') return null;
      throw error;
    }
  }
  const dir = localDir();
  if (!dir) return null;
  return fs.readFile(path.join(dir, key)).catch(() => null);
}

/** Deletes stored images; URLs this app did not store are ignored. Failures are logged. */
export async function deleteImages(urls: string[]) {
  const keys = urls.map(managedKey).filter((key): key is string => key !== null);
  if (keys.length === 0) return;
  try {
    const bucket = r2();
    if (bucket) {
      await bucket.client.send(
        new DeleteObjectsCommand({
          Bucket: bucket.bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })) },
        })
      );
    } else {
      const dir = localDir();
      if (dir) await Promise.all(keys.map((key) => fs.rm(path.join(dir, key), { force: true })));
    }
  } catch (error) {
    console.error('Image deletion failed', error);
  }
}

/** Every stored image of this environment, with its upload time (for the orphan sweep). */
export async function listManagedImages() {
  const files: { url: string; uploadedAt: Date }[] = [];
  const bucket = r2();
  if (bucket) {
    let token: string | undefined;
    do {
      const page = await bucket.client.send(
        new ListObjectsV2Command({
          Bucket: bucket.bucket,
          Prefix: `${ENVIRONMENT}/`,
          ContinuationToken: token,
        })
      );
      for (const object of page.Contents ?? []) {
        if (object.Key && KEY.test(object.Key)) {
          files.push({
            url: `${MEDIA_PREFIX}${object.Key}`,
            uploadedAt: object.LastModified ?? new Date(),
          });
        }
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return files;
  }
  const dir = localDir();
  if (!dir) return files;
  const entries = await fs
    .readdir(path.join(dir, ENVIRONMENT), { recursive: true })
    .catch(() => [] as string[]);
  for (const entry of entries) {
    const key = `${ENVIRONMENT}/${String(entry).split(path.sep).join('/')}`;
    if (!KEY.test(key)) continue;
    const stat = await fs.stat(path.join(dir, key));
    files.push({ url: `${MEDIA_PREFIX}${key}`, uploadedAt: stat.mtime });
  }
  return files;
}
