'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import type { SetupStep } from '@/app/db/queries/studio-setup';
import { cn } from '@/app/lib/utils';

import { call } from './api';

/** First-run steps for a new store, with the sample catalogue on offer while it is empty. */
export function SetupChecklist({
  steps,
  emptyCatalogue,
  setupTokenLeft,
}: {
  steps: SetupStep[];
  emptyCatalogue: boolean;
  setupTokenLeft: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const done = steps.filter((step) => step.done).length;

  const loadSample = async () => {
    setLoading(true);
    try {
      await call('/api/admin/sample-catalogue', { method: 'POST' });
      toast.success('Sample catalogue loaded');
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="setup-heading"
      className="mb-8 border border-border bg-background p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="setup-heading" className="font-serif text-h4">
          Get your store ready
        </h2>
        <p className="text-caption tabular-nums text-muted-foreground">
          {done} of {steps.length} done
        </p>
      </div>
      {setupTokenLeft ? (
        <p role="status" className="mt-3 border border-border bg-surface-muted/50 p-3 text-body-sm">
          You are in: remove <code>OWNER_SETUP_TOKEN</code> from your hosting settings and redeploy,
          so the setup code cannot be used again.
        </p>
      ) : null}
      <ol className="mt-4 divide-y divide-border border-y border-border">
        {steps.map((step, index) => (
          <li key={step.id} className="flex items-start gap-3 py-3">
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-caption tabular-nums',
                step.done
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border text-muted-foreground'
              )}
            >
              {step.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-body-sm font-medium', step.done && 'text-muted-foreground')}>
                {step.href === '/admin' ? (
                  step.title
                ) : (
                  <Link href={step.href} className="link-underline">
                    {step.title}
                  </Link>
                )}
                <span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span>
              </p>
              <p className="text-caption text-muted-foreground">{step.detail}</p>
              {step.id === 'products' && emptyCatalogue ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={loadSample}
                  disabled={loading}
                >
                  {loading ? 'Loading…' : 'Load sample catalogue'}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
