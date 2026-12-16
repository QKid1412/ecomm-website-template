/**
 * A path on this site to go to after signing in, from an untrusted `redirectTo`, or '/'.
 * Resolved the way the browser will resolve it, so `/\evil.example`, `/%09/evil.example` and
 * other tricks that only look like paths cannot leave the site.
 */
export function safeRedirectPath(value: string | null | undefined, origin: string): string {
  if (!value || !value.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(value)) return '/';
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return '/';
  }
  if (url.origin !== new URL(origin).origin) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}
