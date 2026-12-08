import { Suspense } from 'react';

import { getStorefrontSettings } from '@/app/db/queries/settings';
import { Skeleton } from '@/app/components/ui/states';

/** Shared frame for sign-in, password reset and email confirmation. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const settings = await getStorefrontSettings();
  return (
    <div className="grid min-h-[calc(100svh-var(--header-h))] lg:grid-cols-2">
      {/* Wide screens only: on mobile the form should own the view. */}
      <div className="hidden flex-col justify-between bg-surface-inverse p-gutter text-background lg:flex lg:p-16">
        <p className="font-serif text-h3 uppercase tracking-[0.3em]">{settings.name}</p>
        <p className="max-w-[18ch] font-serif text-h1 font-light">{settings.hero.title}</p>
        <p className="text-label font-medium uppercase text-background/70">{settings.tagline}</p>
      </div>

      <div className="flex items-center justify-center py-16 sm:py-24">
        <div className="w-full max-w-md px-gutter">
          <Suspense
            fallback={
              <div className="space-y-4">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-2/3" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            }
          >
            {children}
          </Suspense>
        </div>
      </div>
    </div>
  );
}
