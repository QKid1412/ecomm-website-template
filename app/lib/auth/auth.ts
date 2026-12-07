import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';

import { db } from '@/app/db';
import { revokedSessions } from '@/app/db/schema';
import { clientIp, consumeRateLimit } from '@/app/lib/rate-limit';

import { authConfig } from './config';
import { findOAuthUserId, normalizeEmail, resolveOAuthUser, verifyPasswordUser } from './identity';
import { tryGrantOwnerRole } from './owner';
import { MAX_PASSWORD_LENGTH } from './password';

// Error `code`s reach the client; they say nothing about the account.
class TooManyAttempts extends CredentialsSignin {
  code = 'rate_limited';
}
class SignInUnavailable extends CredentialsSignin {
  code = 'unavailable';
}

/** Limited per IP and per account, checked before the password. Fails closed. */
async function assertSignInAllowed(email: string, request: Request) {
  const results = await Promise.all([
    consumeRateLimit('signInIp', clientIp(request.headers)),
    consumeRateLimit('signInAccount', normalizeEmail(email)),
  ]).catch(() => {
    throw new SignInUnavailable();
  });
  if (results.some((result) => !result.allowed)) throw new TooManyAttempts();
}

const isOAuth = (type?: string) => type === 'oauth' || type === 'oidc';

/** Server code reads the session through ./server.ts, never `auth()` directly. */
export const { handlers, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { type: 'email' }, password: { type: 'password' } },
      async authorize(credentials, request) {
        const email = typeof credentials?.email === 'string' ? credentials.email : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        if (!email || !password || password.length > MAX_PASSWORD_LENGTH) return null;

        await assertSignInAllowed(email, request);
        return verifyPasswordUser(email, password);
      },
    }),
    // Auth.js reads AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET by name.
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? [Google] : []),
  ],
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile, user }) {
      if (!isOAuth(account?.type)) return true;
      const result = await resolveOAuthUser({
        provider: account!.provider,
        providerAccountId: account!.providerAccountId,
        email: profile?.email ?? user.email,
        emailVerified: profile?.email_verified === true,
        name: profile?.name ?? user.name,
        image: user.image,
      });
      return result.ok || `/auth?error=${result.reason}`;
    },

    /** On sign-in: subject = profiles.id for every provider, plus a revocable session id. */
    async jwt({ token, user, account }) {
      if (account && isOAuth(account.type)) {
        const userId = await findOAuthUserId(account.provider, account.providerAccountId);
        if (!userId) throw new Error('OAuth account is not linked to a profile');
        token.sub = userId;
        token.sid = crypto.randomUUID();
        token.authAt = Date.now();
      } else if (user?.id) {
        token.sub = user.id;
        token.sid = crypto.randomUUID();
        token.authAt = Date.now();
      }
      if (account && token.sub) await tryGrantOwnerRole(token.sub);
      return token;
    },
  },
  events: {
    /** Revokes the session server-side, so copies of the cookie stop working too. */
    async signOut(message) {
      const token = 'token' in message ? message.token : null;
      if (!token?.sid) return;
      const expiresAt = new Date(
        typeof token.exp === 'number' ? token.exp * 1000 : Date.now() + 30 * 24 * 3600 * 1000
      );
      await db
        .insert(revokedSessions)
        .values({ sessionId: token.sid, expiresAt })
        .onConflictDoNothing();
    },
  },
});
