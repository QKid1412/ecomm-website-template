'use client';

import { useState } from 'react';
import Link from 'next/link';

import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Spinner } from '@/app/components/ui/spinner';
import { Notice } from '@/app/components/ui/states';
import { postJson } from '@/app/lib/post';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await postJson('/api/auth/password-reset', { email });
      setSent(true);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <p className="eyebrow">Account</p>
      <h1 className="mt-4 text-h2">Reset your password</h1>
      <p className="mt-3 max-w-measure text-body text-muted-foreground">
        Enter the email you sign in with and we will send you a link to choose a new password.
      </p>

      {sent ? (
        <Notice tone="success" className="mt-8">
          If {email} has an account with a password, a reset link is on its way. It works once, for
          30 minutes.
        </Notice>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          {error ? <Notice tone="error">{error}</Notice> : null}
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
          <Button type="submit" size="lg" full disabled={loading}>
            {loading ? <Spinner size="sm" tone="inverse" /> : 'Send reset link'}
          </Button>
        </form>
      )}

      <p className="mt-8 text-body-sm text-muted-foreground">
        Remembered it?{' '}
        <Link href="/auth" className="link-underline text-foreground">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
