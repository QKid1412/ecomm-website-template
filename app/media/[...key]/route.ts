import { isImageKey, readImage } from '@/app/lib/images/storage';

/**
 * Serves stored product and collection images from the private bucket. Names are random and never
 * reused, so responses can be cached for a year by browsers and Vercel's edge.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join('/');
  // Misses are cached briefly too, so made-up names cannot each cost a storage read.
  const notFound = () =>
    new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
  if (!isImageKey(key)) return notFound();
  const body = await readImage(key);
  if (!body) return notFound();
  return new Response(body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
