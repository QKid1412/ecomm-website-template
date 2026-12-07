import type { NextAuthConfig } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    /** This sign-in's revocable session id (see `revoked_sessions`). */
    sid?: string;
    /** When this session signed in (ms), checked against profiles.sessions_valid_after. */
    authAt?: number;
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    sid?: string;
    authAt?: number;
  }
}

/** Shared with middleware, so it must stay edge-safe: no database, no Node APIs (see ./auth.ts). */
export const authConfig = {
  // JWT: required by Credentials and readable in middleware; revocation is checked in ./server.ts.
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: {
    signIn: '/auth',
    error: '/auth',
  },
  providers: [],
  callbacks: {
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      if (token.sid) session.sid = token.sid;
      if (token.authAt) session.authAt = token.authAt;
      return session;
    },
  },
} satisfies NextAuthConfig;
