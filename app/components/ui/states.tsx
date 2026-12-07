import Link from 'next/link';

import { cn } from '@/app/lib/utils';
import { Button } from '@/app/components/ui/button';

/* -------------------------------------------------------------------------- */
/*  Skeletons                                                                   */
/* -------------------------------------------------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse-soft rounded-md bg-surface-muted', className)}
    />
  );
}

/** Matches the real product card's geometry so nothing shifts on load. */
function ProductCardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="aspect-product w-full" />
      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-16" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 sm:gap-y-16 md:grid-cols-3 xl:grid-cols-4"
      aria-busy="true"
      aria-label="Loading products"
    >
      {Array.from({ length: count }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Empty / error states                                                        */
/* -------------------------------------------------------------------------- */

interface StateProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { href?: string; label: string; onClick?: () => void };
  secondaryAction?: { href?: string; label: string; onClick?: () => void };
  className?: string;
  children?: React.ReactNode;
}

export function EmptyState({
  eyebrow,
  title,
  description,
  action,
  secondaryAction,
  className,
  children,
}: StateProps) {
  return (
    <div className={cn('mx-auto max-w-prose py-16 text-center sm:py-24', className)}>
      {eyebrow ? <p className="eyebrow mb-5">{eyebrow}</p> : null}
      <h2 className="text-h2">{title}</h2>
      {description ? (
        <p className="mt-4 text-body-lg text-muted-foreground">{description}</p>
      ) : null}
      {children}
      {action || secondaryAction ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {action ? (
            action.href ? (
              <Button asChild size="lg">
                <Link href={action.href}>{action.label}</Link>
              </Button>
            ) : (
              <Button size="lg" onClick={action.onClick}>
                {action.label}
              </Button>
            )
          ) : null}
          {secondaryAction ? (
            secondaryAction.href ? (
              <Button asChild variant="outline" size="lg">
                <Link href={secondaryAction.href}>{secondaryAction.label}</Link>
              </Button>
            ) : (
              <Button variant="outline" size="lg" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Notices                                                                    */
/* -------------------------------------------------------------------------- */

export function Notice({
  tone,
  className,
  children,
}: {
  tone: 'error' | 'success';
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'border-l-2 bg-surface px-4 py-3 text-body-sm',
        tone === 'error' ? 'border-destructive text-destructive' : 'border-success text-success',
        className
      )}
    >
      {children}
    </p>
  );
}
