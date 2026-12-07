'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Elements, useStripe } from '@stripe/react-stripe-js';
import { toast } from 'sonner';

import { Wordmark } from '@/app/components/layout/Wordmark';
import { Spinner } from '@/app/components/ui/spinner';
import { useStore } from '@/app/lib/store';
import { stripePromise } from '@/app/lib/stripe';
import { Button } from '@/app/components/ui/button';

type Status = 'processing' | 'succeeded' | 'failed' | 'refunded';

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

function Outcome({ status }: { status: Status }) {
  const router = useRouter();

  if (status === 'processing') {
    return (
      <Shell>
        <Spinner size="lg" label="Confirming payment" />
        <h1 className="mt-8 text-h2">Confirming your payment</h1>
        <p className="mt-4 text-body-lg text-muted-foreground">
          This takes a moment. Please do not close this window.
        </p>
      </Shell>
    );
  }

  if (status === 'refunded') {
    return (
      <Shell>
        <p className="eyebrow text-destructive">Sold out</p>
        <h1 className="mt-5 text-h2">A product sold out as you paid</h1>
        <p className="mt-4 text-body-lg text-muted-foreground">
          Someone completed their order for the last one moments before you. Your payment has been
          refunded in full; it can take a few days to appear on your statement.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/shop">Continue shopping</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/orders">View your orders</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (status === 'failed') {
    return (
      <Shell>
        <p className="eyebrow text-destructive">Payment not completed</p>
        <h1 className="mt-5 text-h2">That payment did not go through</h1>
        <p className="mt-4 text-body-lg text-muted-foreground">
          Nothing has been charged. You can try again with the same or a different card.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={() => router.push('/checkout')}>
            Try again
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/cart">Back to bag</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <p className="eyebrow">Order confirmed</p>
      <h1 className="mt-5 text-h1">Thank you.</h1>
      <p className="mt-5 text-body-lg text-muted-foreground">
        Your order is confirmed. We will email a receipt now, and a shipping notice once it ships.
      </p>
      <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/orders">View your orders</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/shop">Continue shopping</Link>
        </Button>
      </div>
    </Shell>
  );
}

/** Handles the Stripe redirect return, where the intent must be re-read. */
function RedirectReturn({ clientSecret }: { clientSecret: string }) {
  const [status, setStatus] = useState<Status>('processing');
  const stripe = useStripe();
  const { clearCart } = useStore();

  const createOrder = useCallback(async () => {
    try {
      // Safe to repeat: a payment becomes at most one order (the webhook may record it first).
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_intent_id: clientSecret.split('_secret_')[0] }),
      });

      const data = (await response.json().catch(() => ({}))) as { code?: string };
      clearCart();
      if (data.code === 'REFUNDED_OUT_OF_STOCK') {
        setStatus('refunded');
        return;
      }
      if (!response.ok && data.code !== 'ORDER_EXISTS') {
        throw new Error('Could not record the order');
      }
    } catch {
      toast.error('Your payment succeeded, but we could not record the order. Contact us.');
    }
  }, [clientSecret, clearCart]);

  useEffect(() => {
    if (!stripe) return;

    stripe.retrievePaymentIntent(clientSecret).then(({ paymentIntent }) => {
      switch (paymentIntent?.status) {
        case 'succeeded':
          setStatus('succeeded');
          createOrder();
          break;
        case 'processing':
          setStatus('processing');
          break;
        default:
          setStatus('failed');
      }
    });
    // createOrder intentionally excluded: the intent must only be settled once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripe, clientSecret]);

  return <Outcome status={status} />;
}

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const clientSecret = searchParams.get('payment_intent_client_secret');

  // Arriving without a redirect means the order was already recorded in checkout.
  if (!clientSecret) return <Outcome status="succeeded" />;

  return (
    <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: 'flat' } }}>
      <RedirectReturn clientSecret={clientSecret} />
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
