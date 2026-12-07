import * as React from 'react';

import { cn } from '@/app/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-12 w-full rounded-md border border-input bg-transparent px-3 font-sans text-body text-foreground shadow-none transition-colors duration-fast ease-soft',
          'placeholder:text-muted-foreground/60',
          'focus:border-foreground focus:outline-none focus:ring-0',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'aria-[invalid=true]:border-destructive',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
