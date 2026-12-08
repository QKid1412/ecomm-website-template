'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/app/components/ui/button';

export function OwnerSetupForm() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Something went wrong');
      router.push('/admin');
      router.refresh();
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      <div className="space-y-2">
        <label htmlFor="setup-code" className="block text-body-sm font-medium">
          Setup code
        </label>
        <input
          id="setup-code"
          type="password"
          autoComplete="off"
          required
          value={token}
          onChange={(event) => setToken(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'setup-error' : 'setup-hint'}
          className="h-11 w-full border border-input bg-background px-3 text-body-sm"
        />
        {error ? (
          <p id="setup-error" role="alert" className="text-caption text-destructive">
            {error}
          </p>
        ) : (
          <p id="setup-hint" className="text-caption text-muted-foreground">
            The value of OWNER_SETUP_TOKEN in your hosting settings.
          </p>
        )}
      </div>
      <Button type="submit" disabled={busy || !token.trim()}>
        {busy ? 'Checking…' : 'Open the studio'}
      </Button>
    </form>
  );
}
