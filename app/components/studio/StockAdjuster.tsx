'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { useSettings } from '@/app/components/SettingsProvider';
import { cn } from '@/app/lib/utils';

/**
 * A variant's stock, with Add / Remove. Each change needs a reason and is logged with the admin;
 * the server refuses to go below zero. Separate from the product form, so it saves on its own.
 */
export function StockAdjuster({
  variantId,
  stock,
  label,
}: {
  variantId: string;
  stock: number;
  label: string;
}) {
  const router = useRouter();
  const lowStock = useSettings().inventory.lowStockThreshold;
  const [open, setOpen] = useState(false);
  const [operation, setOperation] = useState<'add' | 'remove'>('add');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      const response = await fetch(`/api/admin/variants/${variantId}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, quantity: Number(quantity), reason }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: Record<string, string>;
        stock?: number;
      };
      if (!response.ok) {
        setErrors(data.fields ?? { _: data.error ?? 'Could not change stock' });
        return;
      }
      toast.success(`${label}: stock now ${data.stock}`);
      setOpen(false);
      setQuantity('1');
      setReason('');
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-[7rem]">
      <p
        className={cn(
          'mt-2 tabular-nums',
          stock === 0 ? 'text-destructive' : stock <= lowStock ? 'text-gold' : ''
        )}
      >
        {stock}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="ml-2 text-caption link-underline text-muted-foreground"
        >
          Adjust
        </button>
      </p>
      {open ? (
        // A nested <form> is not allowed inside the product form, so this is a group of fields.
        <div
          role="group"
          aria-label={`Adjust stock for ${label}`}
          className="mt-2 w-56 space-y-2 border border-border bg-surface-muted/40 p-2"
        >
          <div className="flex gap-2">
            <select
              aria-label="Add or remove"
              value={operation}
              onChange={(event) => setOperation(event.target.value as 'add' | 'remove')}
              className="h-9 border border-input bg-background px-1 text-body-sm"
            >
              <option value="add">Add</option>
              <option value="remove">Remove</option>
            </select>
            <input
              aria-label="Quantity"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="h-9 w-20 border border-input bg-background px-2 text-body-sm"
            />
          </div>
          {errors.quantity ? (
            <p className="text-caption text-destructive">{errors.quantity}</p>
          ) : null}
          <input
            aria-label="Reason"
            placeholder="Reason (e.g. new batch, damaged)"
            value={reason}
            maxLength={200}
            onChange={(event) => setReason(event.target.value)}
            className="h-9 w-full border border-input bg-background px-2 text-body-sm"
          />
          {errors.reason ? <p className="text-caption text-destructive">{errors.reason}</p> : null}
          {errors._ ? <p className="text-caption text-destructive">{errors._}</p> : null}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="h-9 w-full bg-foreground text-caption text-background disabled:opacity-50"
          >
            {busy ? 'Saving…' : operation === 'add' ? 'Add stock' : 'Remove stock'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
