'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import { useAuth } from '@/app/context/AuthContext';
import { postJson } from '@/app/lib/post';
import { useUrlToken } from '@/app/lib/use-url-token';

const COPY = {
  verifying: { title: 'Confirming your email', body: null },
  verified: {
    title: 'Email confirmed',
    body: 'Thank you. You can now also sign in with Google using this address.',
  },
  invalid: {
    title: 'This link has expired',
    body: 'Links work once, for 24 hours. Send a fresh one from your account page.',
  },
} as const;

export default function VerifyEmailPage() {
  const token = useUrlToken();
  const { user } = useAuth();
  const [status, setStatus] = useState<keyof typeof COPY>(token ? 'verifying' : 'invalid');
  // Tokens are single-use: never post twice (React runs effects twice in development).
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    postJson('/api/auth/verify-email', { token })
      .then(() => setStatus('verified'))
      .catch(() => setStatus('invalid'));
  }, [token]);

  const { title, body } = COPY[status];
  return (
    <div className="w-full">
      <p className="eyebrow">Account</p>
      <h1 className="mt-4 text-h2">{title}</h1>
      {status === 'verifying' ? (
        <div className="mt-8">
          <Spinner />
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-measure text-body text-muted-foreground">{body}</p>
          <Button asChild size="lg" full className="mt-8">
            <Link href={user ? '/account' : '/auth'}>
              {user ? 'Go to your account' : 'Sign in'}
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}
