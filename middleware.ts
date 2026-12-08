import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';

import { authConfig } from '@/app/lib/auth/config';

// Edge-safe: reads the session cookie only. These redirects are navigation conveniences;
// API routes enforce authentication, authorization and rate limits themselves.
const { auth } = NextAuth(authConfig);

const PROTECTED_PATHS = ['/account', '/admin', '/cart', '/checkout', '/orders'];

const SECURITY_HEADERS = {
  'X-DNS-Prefetch-Control': 'on',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-XSS-Protection': '1; mode=block',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.stripe.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://*.stripe.com; frame-src 'self' https://*.stripe.com;",
};

export const middleware = auth((req) => {
  const path = req.nextUrl.pathname;
  const redirect = (to: string) => NextResponse.redirect(new URL(to, req.url));

  if (path.startsWith('/auth/signin')) return redirect('/auth?mode=signin');
  if (path.startsWith('/auth/signup')) return redirect('/auth?mode=signup');
  if (!req.auth && PROTECTED_PATHS.some((p) => path.startsWith(p))) {
    return redirect(`/auth?redirectTo=${encodeURIComponent(path)}`);
  }
  if (req.auth && path === '/auth') return redirect('/');

  // The path, for the not-found page to explain a refused studio visit (always overwritten).
  const headers = new Headers(req.headers);
  headers.set('x-store-path', path);
  const response = NextResponse.next({ request: { headers } });
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  return response;
});

export const config = {
  // Everything except static assets and the health check.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|public/|api/health).*)'],
};
