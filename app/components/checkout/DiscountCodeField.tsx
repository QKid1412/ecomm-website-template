'use client';

import { useState } from 'react';

import { Button } from '@/app/components/ui/button';

/**
 * Enter or remove a discount code. `onApply` asks the server; its error message (the same for
 * every unusable code) is shown under the field.
 */
export function DiscountCodeField({
  applied,
  disabled,
  onApply,
  onRemove,
}: {
  applied: string | null;
  disabled?: boolean;
  onApply: (code: string) => Promise<string | null>;
  onRemove: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (applied) {
    return (
      <div className="flex items-center justify-between gap-3 text-body-sm">
        <span>
          Code <span className="font-mono font-medium">{applied}</span> applied
        </span>
        {disabled ? null : (
          <Button type="button" variant="link" onClick={onRemove}>
            Remove
          </Button>
        )}
      </div>
    );
  }

  const apply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(await onApply(code.trim()));
    setBusy(false);
  };

  return (
    <form onSubmit={apply} noValidate>
      <label htmlFor="discount-code" className="text-body-sm text-muted-foreground">
        Discount code
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="discount-code"
          className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-body-sm uppercase"
          value={code}
          maxLength={32}
          autoComplete="off"
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'discount-code-error' : undefined}
          onChange={(event) => {
            setCode(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" variant="outline" disabled={disabled || busy || !code.trim()}>
          Apply
        </Button>
      </div>
      {error ? (
        <p id="discount-code-error" className="mt-1 text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
