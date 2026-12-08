'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { formatPrice } from '@/app/lib/format';
import type { OrderStatus } from '@/app/lib/order-status';

const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Canada Post', 'Royal Mail', 'Australia Post'];

type Errors = Record<string, string>;

async function send(url: string, body: unknown): Promise<{ ok: boolean; errors: Errors }> {
  const response = await fetch(url, {
    method: url.endsWith('/notes') || url.endsWith('/tracking') ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return { ok: true, errors: {} };
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    fields?: Errors;
  };
  return { ok: false, errors: data.fields ?? { _: data.error ?? 'Request failed' } };
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="mt-1 text-caption text-destructive">
      {message}
    </p>
  ) : null;
}

const inputClass =
  'h-10 w-full border border-input bg-background px-3 text-body-sm aria-[invalid=true]:border-destructive';

/** Carrier (suggested from common ones) and tracking number, shared by shipping and corrections. */
function TrackingFields({
  carrier,
  tracking,
  onCarrier,
  onTracking,
  errors,
  prefix,
}: {
  carrier: string;
  tracking: string;
  onCarrier: (value: string) => void;
  onTracking: (value: string) => void;
  errors: Errors;
  prefix: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${prefix}-carrier`} className="text-caption text-muted-foreground">
          Carrier
        </label>
        <input
          id={`${prefix}-carrier`}
          list="carriers"
          value={carrier}
          maxLength={60}
          onChange={(event) => onCarrier(event.target.value)}
          aria-invalid={Boolean(errors.carrier)}
          aria-describedby={`${prefix}-carrier-error`}
          className={inputClass}
        />
        <datalist id="carriers">
          {CARRIERS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <FieldError id={`${prefix}-carrier-error`} message={errors.carrier} />
      </div>
      <div>
        <label htmlFor={`${prefix}-tracking`} className="text-caption text-muted-foreground">
          Tracking number
        </label>
        <input
          id={`${prefix}-tracking`}
          value={tracking}
          maxLength={40}
          autoComplete="off"
          onChange={(event) => onTracking(event.target.value)}
          aria-invalid={Boolean(errors.tracking_number)}
          aria-describedby={`${prefix}-tracking-error`}
          className={inputClass}
        />
        <FieldError id={`${prefix}-tracking-error`} message={errors.tracking_number} />
      </div>
    </div>
  );
}

/**
 * What can happen to the order next: ship (with tracking, emailing the customer), deliver,
 * correct the tracking, cancel with a full refund and restock, refund a shipped order, or retry
 * a refund that failed. The server decides what is allowed; this only offers the moves it would
 * accept.
 */
export function OrderFulfilment({
  orderId,
  status,
  refunded,
  total,
  email,
  tracking: current,
}: {
  orderId: string;
  status: OrderStatus;
  refunded: boolean;
  total: number;
  email: string | null;
  tracking: { carrier: string | null; number: string } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [carrier, setCarrier] = useState(current?.carrier ?? '');
  const [tracking, setTracking] = useState('');
  const [notify, setNotify] = useState(true);
  const [reason, setReason] = useState('');

  const move = async (
    body: Record<string, unknown>,
    done: string,
    confirm?: string,
    url = `/api/admin/orders/${orderId}`
  ): Promise<boolean> => {
    if (busy || (confirm && !window.confirm(confirm))) return false;
    setBusy(true);
    setErrors({});
    try {
      const result = await send(url, body);
      if (!result.ok) {
        setErrors(result.errors);
        if (result.errors._) toast.error(result.errors._);
        return false;
      }
      toast.success(done);
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  };

  if (status === 'processing') {
    return (
      <div className="space-y-6">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            move(
              {
                status: 'shipped',
                carrier: carrier || undefined,
                tracking_number: tracking || undefined,
                notify,
              },
              'Marked shipped',
              tracking.trim()
                ? undefined
                : 'Mark shipped without a tracking number? You can add one later.'
            );
          }}
        >
          <h3 className="eyebrow">Ship</h3>
          <TrackingFields
            prefix="ship"
            carrier={carrier}
            tracking={tracking}
            onCarrier={setCarrier}
            onTracking={setTracking}
            errors={errors}
          />
          <label className="flex items-center gap-2 text-body-sm">
            <input
              type="checkbox"
              checked={notify}
              onChange={(event) => setNotify(event.target.checked)}
            />
            Email the customer{email ? ` (${email})` : ''} that it is on its way
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Mark shipped'}
          </Button>
        </form>

        <form
          className="space-y-3 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            move(
              { status: 'cancelled', reason: reason || undefined },
              'Cancelled and refunded',
              `Cancel this order, refund ${formatPrice(total)} in full and return its products to stock? This cannot be undone.`
            );
          }}
        >
          <h3 className="eyebrow">Cancel</h3>
          <div>
            <label htmlFor="cancel-reason" className="text-caption text-muted-foreground">
              Reason, for the history (optional, not sent to the customer)
            </label>
            <input
              id="cancel-reason"
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby="reason-error"
              className={inputClass}
            />
            <FieldError id="reason-error" message={errors.reason} />
          </div>
          <Button type="submit" variant="outline" disabled={busy} className="text-destructive">
            Cancel &amp; refund {formatPrice(total)}
          </Button>
        </form>
        <FieldError id="order-error" message={errors._ ?? errors.status} />
      </div>
    );
  }

  if (status === 'shipped' || status === 'delivered') {
    return (
      <div className="space-y-6">
        {status === 'shipped' ? (
          <div className="space-y-3">
            <p className="text-body-sm text-muted-foreground">
              Once it has arrived, mark it delivered: the customer can then review the products.
            </p>
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                move({ status: 'delivered' }, 'Marked delivered', 'Mark this order delivered?')
              }
            >
              {busy ? 'Saving…' : 'Mark delivered'}
            </Button>
          </div>
        ) : (
          <p className="text-body-sm text-muted-foreground">Delivered.</p>
        )}

        <form
          className="space-y-3 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            move(
              { carrier: carrier || undefined, tracking_number: tracking, notify },
              'Tracking saved',
              undefined,
              `/api/admin/orders/${orderId}/tracking`
            ).then((saved) => saved && setTracking(''));
          }}
        >
          <h3 className="eyebrow">{current ? 'Correct the tracking' : 'Add tracking'}</h3>
          <TrackingFields
            prefix="update"
            carrier={carrier}
            tracking={tracking}
            onCarrier={setCarrier}
            onTracking={setTracking}
            errors={errors}
          />
          <label className="flex items-center gap-2 text-body-sm">
            <input
              type="checkbox"
              checked={notify}
              onChange={(event) => setNotify(event.target.checked)}
            />
            Email the customer{email ? ` (${email})` : ''} the new tracking
          </label>
          <Button type="submit" variant="outline" disabled={busy || !tracking.trim()}>
            Save tracking
          </Button>
        </form>

        <form
          className="space-y-3 border-t border-border pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            move(
              { status: 'refunded', reason: reason || undefined },
              'Refunded',
              `Refund ${formatPrice(total)} in full to the customer's card? Returned products are not restocked automatically: add them back in Inventory. This cannot be undone.`
            );
          }}
        >
          <h3 className="eyebrow">Refund</h3>
          <p className="text-caption text-muted-foreground">
            For a return or a problem with the delivery. Refunds the whole order and emails the
            customer.
          </p>
          <div>
            <label htmlFor="refund-reason" className="text-caption text-muted-foreground">
              Reason, for the history (required, not sent to the customer)
            </label>
            <input
              id="refund-reason"
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby="refund-reason-error"
              className={inputClass}
            />
            <FieldError id="refund-reason-error" message={errors.reason} />
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={busy || !reason.trim()}
            className="text-destructive"
          >
            Refund {formatPrice(total)}
          </Button>
        </form>
        <FieldError id="order-error" message={errors._ ?? errors.status} />
      </div>
    );
  }

  if ((status === 'cancelled' || status === 'refunded') && !refunded) {
    return (
      <div className="space-y-3">
        <p className="text-body-sm text-destructive">
          This order is {status} but its refund has not been recorded.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => move({ status }, 'Refund recorded')}
        >
          {busy ? 'Trying…' : 'Retry refund'}
        </Button>
        <FieldError id="order-error" message={errors._ ?? errors.status} />
      </div>
    );
  }

  return (
    <p className="text-body-sm text-muted-foreground">
      {status === 'cancelled'
        ? 'Cancelled and refunded in full.'
        : 'Refunded in full. See the history for when and why.'}
    </p>
  );
}

/** An internal note for the order's history. Never shown to the customer. */
export function OrderNoteForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setErrors({});
        try {
          const result = await send(`/api/admin/orders/${orderId}/notes`, { note });
          if (!result.ok) {
            setErrors(result.errors);
            return;
          }
          setNote('');
          toast.success('Note added');
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="note" className="text-caption text-muted-foreground">
        Internal note (only administrators see it)
      </label>
      <textarea
        id="note"
        value={note}
        maxLength={1000}
        rows={3}
        onChange={(event) => setNote(event.target.value)}
        aria-invalid={Boolean(errors.note)}
        aria-describedby="note-error"
        className="w-full border border-input bg-background px-3 py-2 text-body-sm aria-[invalid=true]:border-destructive"
      />
      <FieldError id="note-error" message={errors.note ?? errors._} />
      <Button type="submit" size="sm" variant="outline" disabled={busy || !note.trim()}>
        {busy ? 'Saving…' : 'Add note'}
      </Button>
    </form>
  );
}
