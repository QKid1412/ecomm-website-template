/**
 * The public origin for metadata and email links: NEXT_PUBLIC_APP_URL (set by vibe-deploy, and
 * by you for a custom domain), else Vercel's production URL. Never from request headers (link
 * poisoning).
 */
export function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return 'http://localhost:3000';
}
