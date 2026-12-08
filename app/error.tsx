'use client';

import { useEffect } from 'react';

import { EmptyState } from './components/ui/states';

/** Any page that fails to render (a database or network error) lands here, inside the site chrome. */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-editorial section">
      <EmptyState
        eyebrow="Something went wrong"
        title="This page could not be loaded"
        description="It is usually momentary. Try again, or come back in a minute."
        action={{ label: 'Try again', onClick: reset }}
        secondaryAction={{ href: '/', label: 'Back home' }}
      />
      {error.digest ? (
        <p className="mt-8 text-center text-caption text-muted-foreground">
          Reference {error.digest}
        </p>
      ) : null}
    </div>
  );
}
