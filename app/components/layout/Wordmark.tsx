'use client';

import Link from 'next/link';

import { useSettings } from '@/app/components/SettingsProvider';
import { cn } from '@/app/lib/utils';

/**
 * The wordmark is the brand's only logotype: a letter-spaced serif caps
 * setting. Never scale it with arbitrary font sizes — use the size prop.
 */
export function Wordmark({
  className,
  size = 'md',
  href = '/',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  href?: string | null;
}) {
  const { name } = useSettings();
  const sizes = {
    sm: 'text-[0.9375rem] tracking-[0.34em]',
    md: 'text-[1.125rem] tracking-[0.38em] sm:text-[1.25rem]',
    lg: 'text-[1.75rem] tracking-[0.4em] sm:text-[2.25rem]',
  };

  const content = (
    <span className={cn('font-serif font-normal uppercase leading-none', sizes[size], className)}>
      {/* The trailing letter-space is trimmed so the mark stays optically centred. */}
      <span className="-mr-[0.38em] inline-block">{name}</span>
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} aria-label={`${name} — home`} className="inline-block">
      {content}
    </Link>
  );
}
