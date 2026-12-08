'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import type { StudioDiscount } from '@/app/db/queries/discounts';
import { formatDateTime, formatPrice } from '@/app/lib/format';
import { call, fieldErrors, fromCents, json, toCents } from './api';

const inputClass =
  'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-body-sm';

interface FormValues {
  code: string;
  kind: 'percent' | 'fixed';
  value: string;
  minSubtotal: string;
  startsAt: string;
  endsAt: string;
  maxRedemptions: string;
  isActive: boolean;
}

const EMPTY: FormValues = {
  code: '',
  kind: 'percent',
  value: '10',
  minSubtotal: '',
  startsAt: '',
  endsAt: '',
  maxRedemptions: '',
  isActive: true,
};

/** ISO → the value of a datetime-local input, in the browser's time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

const fromDiscount = (discount: StudioDiscount): FormValues => ({
  code: discount.code,
  kind: discount.kind,
  value: discount.kind === 'percent' ? String(discount.value) : fromCents(discount.value),
  minSubtotal: discount.minSubtotalCents ? fromCents(discount.minSubtotalCents) : '',
  startsAt: toLocalInput(discount.startsAt),
  endsAt: toLocalInput(discount.endsAt),
  maxRedemptions: discount.maxRedemptions === null ? '' : String(discount.maxRedemptions),
  isActive: discount.isActive,
});

/** Form values → the API's body. Amounts that do not parse are sent as -1 so the API names them. */
function toBody(values: FormValues) {
  const amount = (text: string) => (text.trim() === '' ? 0 : (toCents(text) ?? -1));
  return {
    code: values.code,
    kind: values.kind,
    value: values.kind === 'percent' ? Number(values.value) : amount(values.value),
    minSubtotalCents: amount(values.minSubtotal),
    startsAt: values.startsAt ? new Date(values.startsAt).toISOString() : null,
    endsAt: values.endsAt ? new Date(values.endsAt).toISOString() : null,
    maxRedemptions: values.maxRedemptions.trim() === '' ? null : Number(values.maxRedemptions),
    isActive: values.isActive,
  };
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="text-body-sm">
      <span className="font-medium">{label}</span>
      {children}
      {error ? (
        <span className="text-caption text-destructive">{error}</span>
      ) : hint ? (
        <span className="text-caption text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

function DiscountForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: FormValues;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<FormValues>) => setValues((current) => ({ ...current, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      await onSubmit(values);
    } catch (error) {
      setErrors(fieldErrors(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Code" error={errors.code} hint="What customers type at checkout">
        <input
          className={`${inputClass} uppercase`}
          value={values.code}
          maxLength={32}
          required
          aria-invalid={errors.code ? true : undefined}
          onChange={(event) => set({ code: event.target.value.toUpperCase() })}
        />
      </Field>
      <Field label="Type" error={errors.kind}>
        <select
          className={inputClass}
          value={values.kind}
          onChange={(event) => set({ kind: event.target.value as FormValues['kind'] })}
        >
          <option value="percent">Percent off</option>
          <option value="fixed">Amount off</option>
        </select>
      </Field>
      <Field
        label={values.kind === 'percent' ? 'Percent' : 'Amount'}
        error={errors.value}
        hint={values.kind === 'percent' ? '1–100' : 'Taken off the order subtotal'}
      >
        <input
          className={inputClass}
          inputMode="decimal"
          value={values.value}
          required
          aria-invalid={errors.value ? true : undefined}
          onChange={(event) => set({ value: event.target.value })}
        />
      </Field>
      <Field label="Minimum order" error={errors.minSubtotalCents}>
        <input
          className={inputClass}
          inputMode="decimal"
          value={values.minSubtotal}
          placeholder="None"
          onChange={(event) => set({ minSubtotal: event.target.value })}
        />
      </Field>
      <Field label="Starts" error={errors.startsAt} hint="Empty: straight away">
        <input
          type="datetime-local"
          className={inputClass}
          value={values.startsAt}
          onChange={(event) => set({ startsAt: event.target.value })}
        />
      </Field>
      <Field label="Ends" error={errors.endsAt} hint="Empty: never">
        <input
          type="datetime-local"
          className={inputClass}
          value={values.endsAt}
          onChange={(event) => set({ endsAt: event.target.value })}
        />
      </Field>
      <Field
        label="Usage limit"
        error={errors.maxRedemptions}
        hint="Orders that can use it in total"
      >
        <input
          className={inputClass}
          inputMode="numeric"
          value={values.maxRedemptions}
          placeholder="No limit"
          onChange={(event) => set({ maxRedemptions: event.target.value })}
        />
      </Field>
      <div className="flex flex-col justify-between gap-3">
        <label className="mt-6 flex items-center gap-2 text-body-sm">
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(event) => set({ isActive: event.target.checked })}
          />
          Active
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {submitLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
        </div>
      </div>
      {errors._ ? (
        <p className="text-caption text-destructive sm:col-span-full">{errors._}</p>
      ) : null}
    </form>
  );
}

function describe(discount: StudioDiscount) {
  const amount =
    discount.kind === 'percent'
      ? `${discount.value}% off`
      : `${formatPrice(discount.value / 100)} off`;
  const minimum = discount.minSubtotalCents
    ? ` orders from ${formatPrice(discount.minSubtotalCents / 100)}`
    : '';
  return amount + minimum;
}

function status(discount: StudioDiscount, now: number) {
  if (!discount.isActive) return 'Off';
  if (discount.startsAt && new Date(discount.startsAt).getTime() > now) return 'Scheduled';
  if (discount.endsAt && new Date(discount.endsAt).getTime() <= now) return 'Ended';
  if (
    discount.maxRedemptions !== null &&
    discount.redemptions + discount.reserved >= discount.maxRedemptions
  ) {
    return 'Used up';
  }
  return 'Live';
}

export function DiscountManager({ discounts }: { discounts: StudioDiscount[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-border bg-background p-4">
        <h2 className="eyebrow mb-4">New discount code</h2>
        <DiscountForm
          key={discounts.length}
          initial={EMPTY}
          submitLabel="Create"
          onSubmit={async (values) => {
            await call('/api/admin/discounts', json('POST', toBody(values)));
            toast.success('Discount created');
            router.refresh();
          }}
        />
      </section>

      <section className="rounded-md border border-border bg-background">
        <h2 className="sr-only">Discount codes</h2>
        {discounts.length === 0 ? (
          <p className="p-4 text-body-sm text-muted-foreground">No discount codes yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {discounts.map((discount) => (
              <li key={discount.id} className="p-4">
                {editing === discount.id ? (
                  <DiscountForm
                    initial={fromDiscount(discount)}
                    submitLabel="Save"
                    onCancel={() => setEditing(null)}
                    onSubmit={async (values) => {
                      await call(
                        `/api/admin/discounts/${discount.id}`,
                        json('PATCH', toBody(values))
                      );
                      toast.success('Discount saved');
                      setEditing(null);
                      router.refresh();
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-mono text-body font-medium">{discount.code}</p>
                      <p className="text-body-sm text-muted-foreground">
                        {describe(discount)} · used {discount.redemptions}
                        {discount.maxRedemptions !== null ? ` of ${discount.maxRedemptions}` : ''}
                        {discount.reserved > 0 ? ` · ${discount.reserved} in checkout` : ''}
                        {discount.endsAt ? ` · ends ${formatDateTime(discount.endsAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-md border border-border px-2 py-0.5 text-caption">
                        {status(discount, now)}
                      </span>
                      <Button variant="outline" size="sm" onClick={() => setEditing(discount.id)}>
                        Edit
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
