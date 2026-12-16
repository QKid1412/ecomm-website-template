'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import { useAuth } from '@/app/context/AuthContext';
import { useUrlToken } from '@/app/lib/use-url-token';

const COPY = {
  verifying: { title: 'Confirming your email', body: null },
  verified: {
    title: 'Email confirmed',
    body: 'Thank you. You can now also sign in with Google using this address.',
  },
  invalid: {
    title: 'This link has expired',
    body: 'Links work once, for 24 hours, for the account they were sent to. Send a fresh one from your account page.',
  },
  signin: {
    title: 'Sign in to confirm',
    body: 'For your security, confirming works only while you are signed in to the account this email was sent for. Sign in, and the link will finish the job.',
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
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then((response) =>
        setStatus(response.ok ? 'verified' : response.status === 401 ? 'signin' : 'invalid')
      )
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
            <Link
              href={
                status === 'signin'
                  ? `/auth?redirectTo=${encodeURIComponent(`/auth/verify?token=${token}`)}`
                  : user
                    ? '/account'
                    : '/auth'
              }
            >
              {status === 'signin' || !user ? 'Sign in' : 'Go to your account'}
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}
