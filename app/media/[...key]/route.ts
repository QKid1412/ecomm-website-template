import { isImageKey, readImage } from '@/app/lib/images/storage';

/**
 * Serves stored product and collection images from the private bucket. Names are random and never
 * reused, so responses can be cached for a year by browsers and Vercel's edge.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join('/');
  if (!isImageKey(key)) return new Response('Not found', { status: 404 });
  const body = await readImage(key);
  if (!body) return new Response('Not found', { status: 404 });
  return new Response(body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
