import * as React from 'react';

import { cn } from '@/app/lib/utils';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          'flex min-h-[7.5rem] w-full resize-y rounded-md border border-input bg-transparent px-3 py-3 font-sans text-body text-foreground shadow-none transition-colors duration-fast ease-soft',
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
Textarea.displayName = 'Textarea';

export { Textarea };
