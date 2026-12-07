'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';

import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Spinner } from '@/app/components/ui/spinner';
import { Notice } from '@/app/components/ui/states';
import { postJson } from '@/app/lib/post';
import { useUrlToken } from '@/app/lib/use-url-token';

export default function ResetPasswordPage() {
  const token = useUrlToken();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'This link is incomplete. Request a new one below.'
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirm) return setError('The two passwords do not match.');
    setError(null);
    setLoading(true);
    try {
      await postJson('/api/auth/password-reset/confirm', { token, password });
      // Every session was revoked by the reset; drop this browser's cookie too.
      await signOut({ redirect: false });
      setDone(true);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="w-full">
        <p className="eyebrow">Account</p>
        <h1 className="mt-4 text-h2">Password updated</h1>
        <p className="mt-3 max-w-measure text-body text-muted-foreground">
          You have been signed out everywhere. Sign in again with your new password.
        </p>
        <Button asChild size="lg" full className="mt-8">
          <Link href="/auth">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <p className="eyebrow">Account</p>
      <h1 className="mt-4 text-h2">Choose a new password</h1>
      <p className="mt-3 max-w-measure text-body text-muted-foreground">
        Saving it signs you out on every device.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <p className="text-caption text-muted-foreground">At least 8 characters.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm password</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            required
          />
        </div>
        <Button type="submit" size="lg" full disabled={loading || !token}>
          {loading ? <Spinner size="sm" tone="inverse" /> : 'Save password'}
        </Button>
      </form>

      <p className="mt-8 text-body-sm text-muted-foreground">
        Link expired?{' '}
        <Link href="/auth/forgot" className="link-underline text-foreground">
          Send a new one
        </Link>
      </p>
    </div>
  );
}
