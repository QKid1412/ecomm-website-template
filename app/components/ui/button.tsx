import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/app/lib/utils';

/**
 * Buttons are typographic rather than decorative: a single hairline, letter-spaced caps,
 * and colour from the theme tokens rather than gradients or shadows.
 */
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border font-sans text-nav font-medium uppercase transition-[background-color,color,border-color,opacity] duration-base ease-soft focus-visible:outline-none focus-visible:ring-0 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'border-foreground bg-foreground text-background hover:border-foreground/85 hover:bg-foreground/85',
        outline:
          'border-foreground bg-transparent text-foreground hover:bg-foreground hover:text-background',
        subtle:
          'border-border bg-surface text-foreground hover:border-foreground/40 hover:bg-surface-muted',
        secondary: 'border-transparent bg-secondary text-secondary-foreground hover:bg-border',
        gold: 'border-gold bg-gold text-gold-foreground hover:bg-gold/90',
        ghost:
          'border-transparent bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
        destructive:
          'border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90',
        link: 'border-transparent bg-transparent p-0 text-body-sm font-normal normal-case tracking-normal text-foreground underline underline-offset-4 hover:text-muted-foreground',
      },
      size: {
        sm: 'h-9 px-4',
        default: 'h-11 px-6',
        lg: 'h-14 px-9 text-[0.8125rem] tracking-[0.16em]',
        icon: 'h-10 w-10 px-0',
        iconSm: 'h-8 w-8 px-0',
      },
      full: {
        true: 'w-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, full, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, full, className }))}
        ref={ref}
        type={asChild ? undefined : (type ?? 'button')}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
