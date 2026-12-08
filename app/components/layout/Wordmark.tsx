'use client';

import Image from 'next/image';
import Link from 'next/link';

import { useSettings } from '@/app/components/SettingsProvider';
import { cn } from '@/app/lib/utils';

/**
 * The store's mark: the logo uploaded in Settings, or else the name set in letter-spaced serif
 * caps. Never scale it with arbitrary font sizes — use the size prop.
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
  const { name, brand } = useSettings();
  const sizes = {
    sm: 'text-[0.9375rem] tracking-[0.34em]',
    md: 'text-[1.125rem] tracking-[0.38em] sm:text-[1.25rem]',
    lg: 'text-[1.75rem] tracking-[0.4em] sm:text-[2.25rem]',
  };

  const logoHeights = { sm: 'h-6', md: 'h-8 sm:h-9', lg: 'h-12 sm:h-14' };

  const content = brand.logo ? (
    <Image
      src={brand.logo}
      alt={href ? '' : name}
      width={240}
      height={80}
      priority={size === 'md'}
      className={cn('w-auto max-w-[12rem] object-contain', logoHeights[size], className)}
    />
  ) : (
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
