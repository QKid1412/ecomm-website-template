'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Elements, useStripe } from '@stripe/react-stripe-js';

import { Wordmark } from '@/app/components/layout/Wordmark';
import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import { useStore } from '@/app/lib/store';
import { stripePromise } from '@/app/lib/stripe';

type Outcome =
  | { status: 'processing' }
  | { status: 'succeeded'; orderId: string | null }
  | { status: 'unrecorded' }
  | { status: 'pending' }
  | { status: 'refunded' }
  | { status: 'voided' }
  | { status: 'failed' }
  | { status: 'unknown' };

/** While Stripe reports "processing", check again every few seconds for about a minute. */
const POLL_MS = 3000;
const POLL_TRIES = 20;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border">
        <div className="container-editorial flex h-16 items-center lg:h-20">
          <Wordmark size="sm" />
        </div>
      </header>
      <div className="container-editorial flex flex-1 items-center justify-center py-20">
        <div className="mx-auto max-w-prose text-center">{children}</div>
      </div>
    </div>
  );
}

function Actions({
  primary,
  secondary,
}: {
  primary: [string, string];
  secondary: [string, string];
}) {
  return (
    <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
      <Button asChild size="lg">
        <Link href={primary[0]}>{primary[1]}</Link>
      </Button>
      <Button asChild variant="outline" size="lg">
        <Link href={secondary[0]}>{secondary[1]}</Link>
      </Button>
    </div>
  );
}

function OutcomeView({ outcome }: { outcome: Outcome }) {
  switch (outcome.status) {
    case 'processing':
      return (
        <Shell>
          <Spinner size="lg" label="Confirming payment" />
          <h1 className="mt-8 text-h2">Confirming your payment</h1>
          <p className="mt-4 text-body-lg text-muted-foreground" role="status">
            This takes a moment. Please keep this window open.
          </p>
        </Shell>
      );

    case 'refunded':
      return (
        <Shell>
          <p className="eyebrow text-destructive">Sold out</p>
          <h1 className="mt-5 text-h2">A product sold out as you paid</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Someone completed their order for the last one moments before you. Your payment has been
            refunded in full; it can take a few days to appear on your statement.
          </p>
          <Actions
            primary={['/shop', 'Continue shopping']}
            secondary={['/orders', 'Your orders']}
          />
        </Shell>
      );

    case 'voided':
      return (
        <Shell>
          <p className="eyebrow text-destructive">Payment refunded</p>
          <h1 className="mt-5 text-h2">Your payment has been refunded</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            We could not place this order, so the full amount has been returned to your card. It can
            take a few days to appear on your statement. Your bag is as you left it.
          </p>
          <Actions primary={['/cart', 'Back to bag']} secondary={['/contact', 'Contact us']} />
        </Shell>
      );

    case 'failed':
      return (
        <Shell>
          <p className="eyebrow text-destructive">Payment not completed</p>
          <h1 className="mt-5 text-h2">That payment did not go through</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Nothing has been charged. Your bag is as you left it, so you can try again with the same
            or a different card.
          </p>
          <Actions primary={['/checkout', 'Try again']} secondary={['/cart', 'Back to bag']} />
        </Shell>
      );

    case 'unrecorded':
      return (
        <Shell>
          <p className="eyebrow">Payment received</p>
          <h1 className="mt-5 text-h2">Your payment went through</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            We could not show your order just now. It will appear in your orders within a few
            minutes; if it does not, contact us and we will put it right.
          </p>
          <Actions primary={['/orders', 'Your orders']} secondary={['/contact', 'Contact us']} />
        </Shell>
      );

    case 'pending':
      return (
        <Shell>
          <p className="eyebrow">Payment pending</p>
          <h1 className="mt-5 text-h2">Your bank is still confirming the payment</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Some payments take a little longer. Your order will appear in your orders as soon as it
            is confirmed, and we will email you then.
          </p>
          <Actions
            primary={['/orders', 'Your orders']}
            secondary={['/shop', 'Continue shopping']}
          />
        </Shell>
      );

    case 'unknown':
      return (
        <Shell>
          <p className="eyebrow">Nothing to confirm</p>
          <h1 className="mt-5 text-h2">There is no payment to confirm here</h1>
          <p className="mt-4 text-body-lg text-muted-foreground">
            If you have just paid, your order will appear in your orders shortly.
          </p>
          <Actions
            primary={['/orders', 'Your orders']}
            secondary={['/shop', 'Continue shopping']}
          />
        </Shell>
      );

    case 'succeeded':
      return (
        <Shell>
          <p className="eyebrow">
            Order confirmed
            {outcome.orderId ? ` · ${outcome.orderId.slice(0, 8).toUpperCase()}` : ''}
          </p>
          <h1 className="mt-5 text-h1">Thank you.</h1>
          <p className="mt-5 text-body-lg text-muted-foreground">
            Your order is confirmed. We will email a receipt now, and a shipping notice once it
            ships.
          </p>
          <Actions
            primary={
              outcome.orderId
                ? [`/orders/${outcome.orderId}`, 'View your order']
                : ['/orders', 'Your orders']
            }
            secondary={['/shop', 'Continue shopping']}
          />
        </Shell>
      );
  }
}

/** Records the order for a payment (safe to repeat: the webhook may have recorded it first). */
async function recordOrder(paymentIntentId: string): Promise<Outcome> {
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_intent_id: paymentIntentId }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      code?: string;
      order?: { id?: string };
    };
    if (data.code === 'REFUNDED_OUT_OF_STOCK') return { status: 'refunded' };
    if (data.code === 'PAYMENT_REFUNDED') return { status: 'voided' };
    if (response.ok || data.code === 'ORDER_EXISTS') {
      return { status: 'succeeded', orderId: data.order?.id ?? null };
    }
  } catch {
    /* fall through */
  }
  return { status: 'unrecorded' };
}

/** Reads the payment back from Stripe, then records the order once it has succeeded. */
function ConfirmPayment({ clientSecret }: { clientSecret: string }) {
  const stripe = useStripe();
  const clearCart = useStore((state) => state.clearCart);
  const [outcome, setOutcome] = useState<Outcome>({ status: 'processing' });

  useEffect(() => {
    if (!stripe) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async (tries: number) => {
      const status = await stripe
        .retrievePaymentIntent(clientSecret)
        .then(({ paymentIntent }) => paymentIntent?.status ?? 'unknown')
        .catch(() => 'unknown');
      if (cancelled) return;

      if (status === 'succeeded') {
        const result = await recordOrder(clientSecret.split('_secret_')[0]);
        if (cancelled) return;
        // The bag empties only once the payment has become an order (or been refunded).
        if (result.status !== 'unrecorded' && result.status !== 'voided') void clearCart();
        setOutcome(result);
      } else if (status === 'processing' && tries < POLL_TRIES) {
        timer = setTimeout(() => void check(tries + 1), POLL_MS);
      } else if (status === 'processing') {
        setOutcome({ status: 'pending' });
      } else if (status === 'unknown') {
        setOutcome({ status: 'unknown' });
      } else {
        setOutcome({ status: 'failed' });
      }
    };

    void check(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [stripe, clientSecret, clearCart]);

  return <OutcomeView outcome={outcome} />;
}

function PaymentSuccessContent() {
  const clientSecret = useSearchParams().get('payment_intent_client_secret');

  // Only a real payment is confirmed: a bare visit to this page has nothing to show.
  if (!clientSecret) return <OutcomeView outcome={{ status: 'unknown' }} />;

  return (
    <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: 'flat' } }}>
      <ConfirmPayment clientSecret={clientSecret} />
    </Elements>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <Spinner size="lg" label="Loading" />
        </Shell>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}
