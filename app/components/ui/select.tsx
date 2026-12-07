import * as React from 'react';

import { cn } from '@/app/lib/utils';

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/** Native select, styled to match the Input hairline. */
const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'h-12 w-full rounded-md border border-input bg-transparent px-3 pr-9 font-sans text-body text-foreground shadow-none transition-colors duration-fast ease-soft',
        'focus:border-foreground focus:outline-none focus:ring-0',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

export { Select };
