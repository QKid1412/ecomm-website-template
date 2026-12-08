'use client';

import { Elements } from '@stripe/react-stripe-js';

import PaymentForm from '@/app/components/PaymentForm';
import { Spinner } from '@/app/components/ui/spinner';
import { stripePromise } from '@/app/lib/stripe';

import type { ShippingInfo } from './ShippingForm';

/** Stripe's card form, dressed in the shop's palette and type. */
const APPEARANCE = {
  theme: 'flat',
  variables: {
    colorPrimary: '#1A1714',
    colorBackground: '#FFFFFF',
    colorText: '#1A1714',
    colorTextSecondary: '#6B6259',
    colorDanger: '#A14A40',
    fontFamily: 'Jost, ui-sans-serif, system-ui, sans-serif',
    spacingUnit: '4px',
    borderRadius: '0px',
  },
} as const;

export function PaymentStep({
  address,
  clientSecret,
  amount,
  onEdit,
  onSuccess,
}: {
  address: ShippingInfo;
  clientSecret: string | null;
  amount: number;
  onEdit: () => void;
  onSuccess: () => void;
}) {
  return (
    <div className="mt-10 space-y-8">
      <div className="border border-border p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Shipping to</p>
            <address className="mt-3 space-y-0.5 text-body not-italic text-muted-foreground">
              <span className="block">
                {address.firstName} {address.lastName}
              </span>
              <span className="block">{address.address}</span>
              <span className="block">
                {address.city}, {address.state} {address.zipCode}
              </span>
              <span className="block">{address.country}</span>
            </address>
          </div>
          <button
            type="button"
            onClick={onEdit}
            className="link-underline shrink-0 text-caption text-muted-foreground hover:text-foreground"
          >
            Edit
          </button>
        </div>
      </div>

      {clientSecret ? (
        <Elements stripe={stripePromise} options={{ clientSecret, appearance: APPEARANCE }}>
          <PaymentForm
            amount={amount}
            onSuccess={onSuccess}
            onCancel={onEdit}
            billing={{ country: address.country, postalCode: address.zipCode }}
          />
        </Elements>
      ) : (
        <div className="flex justify-center py-12">
          <Spinner size="lg" label="Loading payment form" />
        </div>
      )}
    </div>
  );
}
