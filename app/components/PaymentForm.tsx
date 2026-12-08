'use client';

import { useState } from 'react';
import { PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { toast } from 'sonner';

import { formatPrice } from '@/app/lib/format';
import { Spinner } from '@/app/components/ui/spinner';
import { Button } from '@/app/components/ui/button';

interface PaymentFormProps {
  amount: number;
  onSuccess: () => void;
  onCancel: () => void;
  /** Billing country and postcode to start from (the shipping address's); the shopper can change them. */
  billing?: { country: string; postalCode: string };
}

/**
 * Renders inside the <Elements> provider created by the checkout page, which
 * already owns the PaymentIntent — this component only confirms it.
 */
export default function PaymentForm({ amount, onSuccess, onCancel, billing }: PaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!stripe || !elements) return;

    setIsProcessing(true);

    try {
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/payment-success`,
        },
      });

      // A resolved promise with an error means the payment was not redirected.
      if (error?.payment_intent?.status === 'canceled') {
        // Left open too long: a discount code it held was given back, so start a fresh payment.
        toast.error('This payment timed out. Continue to payment again to finish your order.');
        onCancel();
      } else if (error) {
        toast.error(error.message || 'We could not take that payment');
      } else {
        onSuccess();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'We could not take that payment');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="border border-border bg-surface p-5 sm:p-6">
        <PaymentElement
          options={
            billing
              ? {
                  defaultValues: {
                    billingDetails: {
                      address: { country: billing.country, postal_code: billing.postalCode },
                    },
                  },
                }
              : undefined
          }
        />
      </div>

      <div className="space-y-3">
        <Button type="submit" size="lg" full disabled={!stripe || isProcessing}>
          {isProcessing ? (
            <Spinner size="sm" tone="inverse" label="Processing payment" />
          ) : (
            `Pay ${formatPrice(amount)}`
          )}
        </Button>
        <Button type="button" variant="subtle" full onClick={onCancel} disabled={isProcessing}>
          Back to shipping
        </Button>
      </div>
    </form>
  );
}
