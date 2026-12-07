'use client';

import { Minus, Plus } from 'lucide-react';

import { cn } from '@/app/lib/utils';

interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Accessible name, e.g. the product title. */
  label: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

/**
 * A typographic stepper instead of a <select>: bigger tap targets on mobile,
 * and it reads as part of the type system rather than an OS control.
 */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  size = 'md',
  disabled = false,
  className,
}: QuantityStepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const buttonSize = size === 'sm' ? 'h-9 w-9' : 'h-12 w-12';

  return (
    <div
      className={cn('inline-flex items-stretch border border-border', className)}
      role="group"
      aria-label={`Quantity for ${label}`}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label={`Decrease quantity for ${label}`}
        className={cn(
          buttonSize,
          'inline-flex items-center justify-center text-foreground transition-colors duration-fast ease-soft hover:bg-surface-muted disabled:opacity-30 disabled:hover:bg-transparent'
        )}
      >
        <Minus aria-hidden="true" className="h-3.5 w-3.5" />
      </button>

      <input
        type="number"
        inputMode="numeric"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        aria-label={`Quantity for ${label}`}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10);
          if (!Number.isNaN(next)) onChange(clamp(next));
        }}
        className={cn(
          size === 'sm' ? 'w-10 text-body-sm' : 'w-12 text-body',
          'border-0 bg-transparent p-0 text-center font-sans tabular-nums text-foreground focus:outline-none focus:ring-0'
        )}
      />

      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= max}
        aria-label={`Increase quantity for ${label}`}
        className={cn(
          buttonSize,
          'inline-flex items-center justify-center text-foreground transition-colors duration-fast ease-soft hover:bg-surface-muted disabled:opacity-30 disabled:hover:bg-transparent'
        )}
      >
        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
