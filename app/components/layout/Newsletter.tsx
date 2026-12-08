'use client';

import { useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';

import { validateEmail } from '@/app/lib/validation';
import { cn } from '@/app/lib/utils';
import { Spinner } from '@/app/components/ui/spinner';
import { useSettings } from '@/app/components/SettingsProvider';

type Status = 'idle' | 'submitting' | 'done' | 'error';

/**
 * Signups are recorded through the existing contact-message path, now served
 * by `/api/contact` and written to Neon — so no new backend or schema is
 * introduced for the newsletter.
 */
export function Newsletter({ className }: { className?: string }) {
  const { newsletter } = useSettings();
  const inputId = useId();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!validateEmail(email.trim())) {
      setStatus('error');
      setMessage('Please enter a valid email address.');
      return;
    }

    setStatus('submitting');
    setMessage(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'newsletter',
          name: 'Newsletter signup',
          email: email.trim(),
          message: 'Requested to join the newsletter.',
        }),
      });

      if (!response.ok) throw new Error('Signup failed');

      setStatus('done');
      setMessage('You are on the list. Look out for our next email.');
      setEmail('');
    } catch {
      setStatus('error');
      setMessage('We could not sign you up just now. Please try again.');
    }
  };

  return (
    <div className={cn('max-w-prose', className)}>
      <p className="eyebrow">Newsletter</p>
      <h2 className="mt-4 text-h3">{newsletter.title}</h2>
      {newsletter.text ? (
        <p className="mt-3 text-body text-muted-foreground">{newsletter.text}</p>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-7">
        <div className="flex items-end gap-3 border-b border-foreground/30 pb-2 focus-within:border-foreground">
          <label htmlFor={inputId} className="sr-only">
            Email address
          </label>
          <input
            id={inputId}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (status === 'error') setStatus('idle');
            }}
            placeholder="your@email.com"
            aria-invalid={status === 'error' || undefined}
            aria-describedby={message ? 'newsletter-status' : undefined}
            className="h-10 w-full border-0 bg-transparent p-0 text-body text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0"
          />
          <button
            type="submit"
            disabled={status === 'submitting'}
            className="inline-flex h-10 shrink-0 items-center gap-2 text-nav font-medium uppercase transition-opacity duration-fast hover:opacity-60 disabled:opacity-40"
          >
            {status === 'submitting' ? (
              <Spinner size="sm" label="Signing up" />
            ) : (
              <>
                Sign up
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        {message ? (
          <p
            id="newsletter-status"
            role="status"
            className={cn(
              'mt-3 text-caption',
              status === 'error' ? 'text-destructive' : 'text-muted-foreground'
            )}
          >
            {message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
