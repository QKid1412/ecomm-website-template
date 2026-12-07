import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { cn } from '@/app/lib/utils';

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'start' | 'center';
  /** Optional trailing link, e.g. "View all". */
  action?: { href: string; label: string };
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

/**
 * The one heading block used across the storefront, so every section shares
 * the same rhythm: eyebrow → serif title → a single line of description.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'start',
  action,
  as: Heading = 'h2',
  className,
}: SectionHeadingProps) {
  const centered = align === 'center';

  return (
    <div
      className={cn(
        'flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between',
        centered && 'sm:flex-col sm:items-center',
        className
      )}
    >
      <div className={cn('max-w-prose space-y-3', centered && 'text-center')}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <Heading className={Heading === 'h1' ? 'text-h1' : 'text-h2'}>{title}</Heading>
        {description ? <p className="text-body-lg text-muted-foreground">{description}</p> : null}
      </div>

      {action ? (
        <Link
          href={action.href}
          className="group inline-flex shrink-0 items-center gap-2 text-nav font-medium uppercase text-foreground"
        >
          <span className="link-underline">{action.label}</span>
          <ArrowRight
            aria-hidden="true"
            className="h-4 w-4 transition-transform duration-base ease-editorial group-hover:translate-x-1"
          />
        </Link>
      ) : null}
    </div>
  );
}
