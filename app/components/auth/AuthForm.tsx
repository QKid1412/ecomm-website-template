'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '@/app/context/AuthContext';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Spinner } from '@/app/components/ui/spinner';
import { Notice } from '@/app/components/ui/states';
import { safeRedirectPath } from '@/app/lib/redirect';

interface AuthFormProps {
  mode?: 'signin' | 'signup';
}

/** Messages for the `?error=` codes Auth.js and the OAuth link step redirect with. */
function describeAuthError(code: string | null): string | null {
  switch (code) {
    case null:
      return null;
    case 'EmailInUse':
    case 'OAuthAccountNotLinked':
      return 'This email already has a password. Sign in with it, and confirm your email from your account to use Google as well.';
    case 'EmailUnverified':
      return 'Google has not verified this email address, so it cannot be used to sign in.';
    case 'CredentialsSignin':
      return 'Incorrect email or password.';
    default:
      return 'We could not sign you in. Please try again.';
  }
}

/** Only same-site paths — never an absolute URL from the query string. */
const safeRedirect = (value: string | null) =>
  safeRedirectPath(
    value,
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin
  );

export default function AuthForm({ mode = 'signin' }: AuthFormProps) {
  const [isSignUp, setIsSignUp] = useState(mode === 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(() =>
    describeAuthError(searchParams.get('error'))
  );
  const [loading, setLoading] = useState(false);

  const { signIn, signUp, signInWithGoogle, googleEnabled } = useAuth();
  const router = useRouter();
  const redirectTo = safeRedirect(searchParams.get('redirectTo'));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (isSignUp) {
        await signUp(email, password, fullName);
      } else {
        await signIn(email, password);
      }
      router.push(redirectTo);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      await signInWithGoogle(redirectTo);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not continue with Google.');
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <p className="eyebrow">{isSignUp ? 'New here' : 'Welcome back'}</p>
      <h1 className="mt-4 text-h2">{isSignUp ? 'Create an account' : 'Sign in'}</h1>
      <p className="mt-3 max-w-measure text-body text-muted-foreground">
        {isSignUp
          ? 'An account keeps your wishlist, addresses and order history in one place.'
          : 'Sign in to see your orders, saved products and saved addresses.'}
      </p>

      {error ? (
        <Notice tone="error" className="mt-8">
          {error}
        </Notice>
      ) : null}

      {/* Shown only when the server has Google credentials configured. */}
      {googleEnabled ? (
        <>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="mt-8 inline-flex h-12 w-full items-center justify-center gap-3 border border-border text-nav font-medium uppercase transition-colors duration-base ease-soft hover:border-foreground disabled:opacity-40"
          >
            <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="my-8 flex items-center gap-4">
            <span className="rule flex-1" />
            <span className="text-caption text-muted-foreground">or</span>
            <span className="rule flex-1" />
          </div>
        </>
      ) : null}

      <form onSubmit={handleSubmit} className={googleEnabled ? 'space-y-6' : 'mt-8 space-y-6'}>
        {isSignUp ? (
          <div className="space-y-2">
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={isSignUp ? 8 : undefined}
            required
          />
          {isSignUp ? (
            <p className="text-caption text-muted-foreground">At least 8 characters.</p>
          ) : (
            <Link
              href="/auth/forgot"
              className="link-underline inline-block text-caption text-muted-foreground"
            >
              Forgot your password?
            </Link>
          )}
        </div>

        <Button type="submit" size="lg" full disabled={loading}>
          {loading ? <Spinner size="sm" tone="inverse" /> : isSignUp ? 'Create account' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-8 text-body-sm text-muted-foreground">
        {isSignUp ? 'Already have an account?' : 'New here?'}{' '}
        <button
          type="button"
          onClick={() => {
            setIsSignUp((value) => !value);
            setError(null);
          }}
          disabled={loading}
          className="link-underline text-foreground"
        >
          {isSignUp ? 'Sign in instead' : 'Create an account'}
        </button>
      </p>

      <p className="mt-4 text-caption text-muted-foreground">
        By continuing you agree to our{' '}
        <Link href="/contact" className="link-underline">
          terms and privacy practices
        </Link>
        .
      </p>
    </div>
  );
}
