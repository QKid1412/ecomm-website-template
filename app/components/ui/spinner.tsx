'use client';

import { cn } from '@/app/lib/utils';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'ink' | 'inverse';
  className?: string;
  label?: string;
}

export function Spinner({ size = 'md', tone = 'ink', className, label = 'Loading' }: SpinnerProps) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-9 w-9',
  };

  return (
    <span role="status" aria-live="polite" className="inline-flex items-center">
      <span
        className={cn(
          'animate-spin rounded-full border border-current border-t-transparent',
          sizeClasses[size],
          tone === 'ink' ? 'text-foreground/40' : 'text-background/60',
          className
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
