'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { DiscountCodeField } from '@/app/components/checkout/DiscountCodeField';
import { OrderSummary } from '@/app/components/checkout/OrderSummary';
import { PaymentStep } from '@/app/components/checkout/PaymentStep';
import {
  EMPTY_SHIPPING,
  ShippingForm,
  type ShippingInfo,
} from '@/app/components/checkout/ShippingForm';
import { Wordmark } from '@/app/components/layout/Wordmark';
import { Spinner } from '@/app/components/ui/spinner';
import { EmptyState } from '@/app/components/ui/states';
import { useSettings } from '@/app/components/SettingsProvider';
import { shippingFor } from '@/app/lib/settings';
import { useStore } from '@/app/lib/store';
import { cn } from '@/app/lib/utils';

type CheckoutStep = 'shipping' | 'payment';

const STEPS: Array<{ id: CheckoutStep; label: string }> = [
  { id: 'shipping', label: 'Shipping' },
  { id: 'payment', label: 'Payment' },
];

interface Quote {
  subtotal: number;
  shipping: number;
  discount: { code: string; amount: number } | null;
  amount: number;
}

/** Decimal strings from the API → numbers for display. */
const toQuote = (data: {
  subtotal: string;
  shipping: string;
  discount: { code: string; amount: string } | null;
  amount: string;
}): Quote => ({
  subtotal: Number(data.subtotal),
  shipping: Number(data.shipping),
  discount: data.discount
    ? { code: data.discount.code, amount: Number(data.discount.amount) }
    : null,
  amount: Number(data.amount),
});

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, getCartTotal, clearCart } = useStore();

  const [currentStep, setCurrentStep] = useState<CheckoutStep>('shipping');
  const [shippingInfo, setShippingInfo] = useState<ShippingInfo>(EMPTY_SHIPPING);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  // What the server will charge, priced from Neon; shown once the payment is created.
  const [quote, setQuote] = useState<Quote | null>(null);
  const [discountCode, setDiscountCode] = useState<string | null>(null);
  const [preparingPayment, setPreparingPayment] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Pre-fill from the saved profile so returning shoppers type as little as possible.
  useEffect(() => {
    (async () => {
      try {
        const response = await fetch('/api/me');
        if (!response.ok) return;
        const { profile } = (await response.json()) as {
          profile?: Partial<
            Record<
              | 'full_name'
              | 'email'
              | 'address'
              | 'city'
              | 'state'
              | 'postal_code'
              | 'country'
              | 'phone',
              string
            >
          >;
        };
        if (!profile) return;

        const [firstName = '', ...rest] = (profile.full_name || '').split(' ');
        setShippingInfo({
          firstName,
          lastName: rest.join(' '),
          email: profile.email || '',
          address: profile.address || '',
          city: profile.city || '',
          state: profile.state || '',
          zipCode: profile.postal_code || '',
          country: profile.country || 'US',
          phone: profile.phone || '',
        });
      } catch {
        /* A pre-fill failure must never block checkout. */
      }
    })();
  }, []);

  const rule = useSettings().shipping;
  const subtotal = getCartTotal();
  // An estimate until the server quotes the order (with any discount).
  const shipping = quote?.shipping ?? shippingFor(Math.round(subtotal * 100), rule) / 100;
  const total = quote?.amount ?? subtotal + shipping;

  const lines = () =>
    cart.map((item) => ({ variant_id: item.variant.id, quantity: item.quantity }));

  /** Asks the server what the code takes off; returns an error message, or null when applied. */
  const applyCode = async (code: string) => {
    try {
      const response = await fetch('/api/checkout/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: lines(), discount_code: code }),
      });
      const data = await response.json();
      if (!response.ok) return (data.error as string) ?? 'This code cannot be used';
      setQuote(toQuote(data));
      setDiscountCode(data.discount?.code ?? null);
      return null;
    } catch {
      return 'Could not check the code. Please try again.';
    }
  };

  const removeCode = () => {
    setDiscountCode(null);
    setQuote(null);
  };

  const startPayment = async () => {
    setPreparingPayment(true);
    try {
      // Products, quantities and the address; the server prices the order from Neon.
      const response = await fetch('/api/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: lines(),
          shipping_address: shippingInfo,
          discount_code: discountCode ?? undefined,
        }),
      });

      const data = await response.json();
      if (data.fields?.discount_code) removeCode();
      if (data.error) throw new Error(data.error);

      setClientSecret(data.clientSecret);
      setQuote(toQuote(data));
      setCurrentStep('payment');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'We could not start the payment. Please try again.'
      );
    } finally {
      setPreparingPayment(false);
    }
  };

  const handlePaymentSuccess = async () => {
    try {
      // The server verifies the payment with Stripe; the webhook may already have recorded it.
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_intent_id: clientSecret?.split('_secret_')[0] }),
      });

      const data = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
      if (data.code === 'REFUNDED_OUT_OF_STOCK') {
        clearCart();
        toast.error(data.error);
        router.push('/orders');
        return;
      }
      if (!response.ok && data.code !== 'ORDER_EXISTS') {
        throw new Error('Could not record the order');
      }

      clearCart();
      router.push('/payment-success');
    } catch {
      toast.error('Your payment went through, but we could not record the order. Contact us.');
    }
  };

  if (!mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size="lg" label="Preparing checkout" />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="container-editorial section">
        <EmptyState
          eyebrow="Checkout"
          title="There is nothing to check out"
          description="Your bag is empty. Add a product and it will appear here."
          action={{ href: '/shop', label: 'Shop all products' }}
        />
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((step) => step.id === currentStep);

  return (
    <div className="min-h-screen">
      {/* Checkout runs its own minimal chrome: no navigation away from the flow. */}
      <header className="border-b border-border">
        <div className="container-editorial flex h-16 items-center justify-between gap-4 lg:h-20">
          <Wordmark size="sm" />
          <Link href="/cart" className="link-underline text-nav font-medium uppercase">
            Back to bag
          </Link>
        </div>
      </header>

      <div className="container-editorial py-12 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <nav aria-label="Checkout progress">
              <ol className="flex items-center gap-6">
                {STEPS.map((step, index) => (
                  <li key={step.id} className="flex items-center gap-3">
                    <span
                      aria-current={index === currentIndex ? 'step' : undefined}
                      className={cn(
                        'text-nav font-medium uppercase',
                        index === currentIndex
                          ? 'text-foreground'
                          : index < currentIndex
                            ? 'text-muted-foreground'
                            : 'text-muted-foreground/50'
                      )}
                    >
                      {index + 1} · {step.label}
                    </span>
                    {index < STEPS.length - 1 ? (
                      <span aria-hidden="true" className="h-px w-10 bg-border" />
                    ) : null}
                  </li>
                ))}
              </ol>
            </nav>

            <h1 className="mt-8 text-h2">
              {currentStep === 'shipping' ? 'Where should it go?' : 'Payment'}
            </h1>

            {currentStep === 'shipping' ? (
              <ShippingForm
                value={shippingInfo}
                onChange={setShippingInfo}
                onSubmit={startPayment}
                submitting={preparingPayment}
              />
            ) : (
              <PaymentStep
                address={shippingInfo}
                clientSecret={clientSecret}
                amount={total}
                onEdit={() => setCurrentStep('shipping')}
                onSuccess={handlePaymentSuccess}
              />
            )}
          </div>

          <aside className="lg:col-span-5">
            <OrderSummary
              cart={cart}
              subtotal={quote?.subtotal ?? subtotal}
              discount={quote?.discount ?? null}
              shipping={shipping}
              total={total}
              codeField={
                <DiscountCodeField
                  applied={discountCode}
                  disabled={currentStep === 'payment' || preparingPayment}
                  onApply={applyCode}
                  onRemove={removeCode}
                />
              }
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
