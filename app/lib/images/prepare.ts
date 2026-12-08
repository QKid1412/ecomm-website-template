import sharp, { type Metadata } from 'sharp';

/**
 * Uploaded images are decoded and re-encoded before they are stored: the format is read from the
 * pixels (never the file name or the browser's content type), so a script or document renamed to
 * .jpg fails to decode; re-encoding drops metadata (location, camera) and anything appended to
 * the file; oversized photographs are scaled down.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel functions accept at most 4.5 MB
export const MIN_DIMENSION = 200;
export const MAX_DIMENSION = 6000;
const STORED_MAX_EDGE = 2400;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'avif']);

export type Prepared =
  | { ok: true; body: Buffer; width: number; height: number }
  | { ok: false; error: string };

export async function prepareImage(
  input: Buffer,
  { minDimension = MIN_DIMENSION }: { minDimension?: number } = {}
): Promise<Prepared> {
  if (input.length === 0) return { ok: false, error: 'The file is empty' };
  if (input.length > MAX_UPLOAD_BYTES) return { ok: false, error: 'Images can be at most 4 MB' };

  let metadata: Metadata;
  try {
    // limitInputPixels guards against decompression bombs before any pixel is decoded.
    metadata = await sharp(input, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).metadata();
  } catch {
    return { ok: false, error: 'Not a JPEG, PNG, WebP or AVIF image' };
  }
  if (!metadata.format || !FORMATS.has(metadata.format)) {
    return { ok: false, error: 'Not a JPEG, PNG, WebP or AVIF image' };
  }
  if ((metadata.pages ?? 1) > 1) return { ok: false, error: 'Animated images are not supported' };
  const { width = 0, height = 0 } = metadata;
  if (width < minDimension || height < minDimension) {
    return {
      ok: false,
      error: `Images must be at least ${minDimension} × ${minDimension} pixels`,
    };
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    return { ok: false, error: `Images can be at most ${MAX_DIMENSION} pixels on a side` };
  }

  try {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION })
      .rotate() // apply the camera's orientation before the metadata is dropped
      .resize({
        width: STORED_MAX_EDGE,
        height: STORED_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { ok: true, body: data, width: info.width, height: info.height };
  } catch {
    return { ok: false, error: 'This image could not be read' };
  }
}
