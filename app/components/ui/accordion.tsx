'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';

import { cn } from '@/app/lib/utils';

interface AccordionItemProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

/**
 * Hairline accordion for product details. Built on buttons + aria rather than
 * <details> so the open/close transition can be eased.
 */
export function AccordionItem({ title, children, defaultOpen = false }: AccordionItemProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();

  return (
    <div className="border-b border-border">
      <h3>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          id={`${id}-trigger`}
          className="flex w-full items-center justify-between gap-4 py-5 text-left font-sans text-nav font-medium uppercase text-foreground transition-colors duration-fast hover:text-muted-foreground"
        >
          {title}
          <Plus
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0 transition-transform duration-base ease-editorial',
              open && 'rotate-45'
            )}
          />
        </button>
      </h3>

      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-trigger`}
        hidden={!open}
        className="pb-6"
      >
        <div className="max-w-measure text-body text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

export function Accordion({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('border-t border-border', className)}>{children}</div>;
}
