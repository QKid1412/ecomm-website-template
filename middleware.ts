import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';

import { authConfig } from '@/app/lib/auth/config';

// Edge-safe: reads the session cookie only. These redirects are navigation conveniences;
// API routes enforce authentication, authorization and rate limits themselves. Every response
// that passes through here (pages, API answers and redirects) carries the security headers.
const { auth } = NextAuth(authConfig);

const PROTECTED_PATHS = ['/account', '/admin', '/cart', '/checkout', '/orders'];

// Stripe.js loads from js.stripe.com and frames its payment fields; 'unsafe-inline' covers
// Next's inline bootstrap scripts. 'unsafe-eval' is for the development server only.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"} https://*.stripe.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.stripe.com",
  "frame-src 'self' https://*.stripe.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

const SECURITY_HEADERS = {
  // No `preload`: joining the browsers' preload list is a separate, hard-to-undo choice.
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  // Deprecated filter; modern guidance is to switch it off and rely on the CSP.
  'X-XSS-Protection': '0',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
};

function secure<T extends Response>(response: T): T {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  return response;
}

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Called by other servers: Stripe's webhook, and an identity provider posting back to Auth.js.
const CROSS_SITE_ALLOWED = ['/api/webhooks/', '/api/auth/callback/'];

/**
 * A browser sends Origin with every write; one from another site is refused, so a page elsewhere
 * cannot act with a visitor's session (cookies are SameSite=Lax as well). Requests without an
 * Origin (servers, scripts) still meet each route's own authentication.
 */
function crossSiteWrite(req: Request, path: string) {
  if (!WRITES.has(req.method) || !path.startsWith('/api/')) return false;
  if (CROSS_SITE_ALLOWED.some((prefix) => path.startsWith(prefix))) return false;
  const origin = req.headers.get('origin');
  if (origin === null) return false;
  try {
    return (
      new URL(origin).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))
    );
  } catch {
    return true; // "null" or malformed
  }
}

export const middleware = auth((req) => {
  const path = req.nextUrl.pathname;
  const redirect = (to: string) => secure(NextResponse.redirect(new URL(to, req.url)));

  if (crossSiteWrite(req, path)) {
    return secure(
      NextResponse.json({ error: 'Cross-site requests are not accepted' }, { status: 403 })
    );
  }

  if (path.startsWith('/auth/signin')) return redirect('/auth?mode=signin');
  if (path.startsWith('/auth/signup')) return redirect('/auth?mode=signup');
  if (!req.auth && PROTECTED_PATHS.some((p) => path.startsWith(p))) {
    return redirect(`/auth?redirectTo=${encodeURIComponent(path)}`);
  }
  if (req.auth && path === '/auth') return redirect('/');

  return secure(NextResponse.next());
});

export const config = {
  // Everything except static assets and the health check.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|public/|api/health).*)'],
};
