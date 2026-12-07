'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/app/context/AuthContext';
import { useSettings } from '@/app/components/SettingsProvider';
import { freeShippingRemaining, shippingFor } from '@/app/lib/settings';
import { formatPrice } from '@/app/lib/format';
import { describeVariant } from '@/app/lib/variants';
import { useStore } from '@/app/lib/store';
import { useUIStore } from '@/app/lib/ui-store';
import { getProductImage } from '@/app/lib/utils';
import { QuantityStepper } from '@/app/components/ui/quantity-stepper';
import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { Button } from '@/app/components/ui/button';

export function CartDrawer() {
  const { cartOpen, closeCart } = useUIStore();
  const { cart, removeFromCart, updateQuantity } = useStore();
  const { user } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    // Reconcile with the server copy whenever a signed-in shopper opens the cart.
    if (cartOpen && user && mounted) {
      useStore.getState().fetchCart();
    }
  }, [cartOpen, user, mounted]);

  const subtotal = cart.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const rule = useSettings().shipping;
  const remaining = freeShippingRemaining(Math.round(subtotal * 100), rule) / 100;
  const shipping = shippingFor(Math.round(subtotal * 100), rule) / 100;

  const handleCheckout = () => {
    closeCart();
    router.push(user ? '/checkout' : '/auth?redirectTo=%2Fcheckout');
  };

  return (
    <Overlay open={cartOpen} onClose={closeCart} side="right" label="Shopping bag">
      <OverlayHeader
        title={`Your bag${cart.length > 0 ? ` (${cart.length})` : ''}`}
        onClose={closeCart}
        closeLabel="Close bag"
      />

      {cart.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-gutter text-center">
          <div className="space-y-3">
            <p className="eyebrow">Nothing here yet</p>
            <h2 className="text-h3">Your bag is empty</h2>
            <p className="mx-auto max-w-[30ch] text-body text-muted-foreground">
              Products you add will wait here while you keep looking.
            </p>
          </div>
          <Button asChild data-autofocus onClick={closeCart}>
            <Link href="/shop">Explore the shop</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain px-gutter">
            <ul className="divide-y divide-border">
              {cart.map((item) => (
                <li key={item.variant.id} className="flex gap-4 py-6">
                  <Link
                    href={`/products/${item.product.slug}`}
                    onClick={closeCart}
                    className="media-frame aspect-product w-20 shrink-0 sm:w-24"
                  >
                    <Image
                      src={getProductImage(item.product)}
                      alt={item.product.name}
                      fill
                      sizes="96px"
                      className="object-cover object-center"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                    <div className="space-y-1">
                      {item.product.categories?.name ? (
                        <p className="eyebrow">{item.product.categories.name}</p>
                      ) : null}
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-serif text-[1.0625rem] leading-snug">
                          <Link
                            href={`/products/${item.product.slug}`}
                            onClick={closeCart}
                            className="link-underline"
                          >
                            {item.product.name}
                          </Link>
                        </h3>
                        <p className="shrink-0 text-price tabular-nums">
                          {formatPrice(item.variant.price * item.quantity)}
                        </p>
                      </div>
                      {describeVariant(item.product, item.variant) ? (
                        <p className="mt-1 text-caption text-muted-foreground">
                          {describeVariant(item.product, item.variant)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <QuantityStepper
                        size="sm"
                        label={item.product.name}
                        value={item.quantity}
                        max={Math.max(item.product.stock || 99, 1)}
                        onChange={(quantity) => updateQuantity(item.variant.id, quantity)}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          removeFromCart(item.variant.id);
                          toast.success('Removed from your bag');
                        }}
                        className="link-underline text-caption text-muted-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border px-gutter py-6">
            {remaining > 0 ? (
              <p className="mb-4 text-caption text-muted-foreground">
                {formatPrice(remaining)} away from complimentary shipping.
              </p>
            ) : (
              <p className="mb-4 text-caption text-muted-foreground">
                Complimentary shipping applied.
              </p>
            )}

            <div className="flex items-baseline justify-between">
              <span className="eyebrow text-foreground">Subtotal</span>
              <span className="text-price-lg tabular-nums">{formatPrice(subtotal)}</span>
            </div>
            <p className="mt-1 text-caption text-muted-foreground">
              {shipping > 0
                ? `Shipping ${formatPrice(shipping)}, added at checkout.`
                : 'Shipping is on us.'}
            </p>

            <Button full size="lg" className="mt-6" data-autofocus onClick={handleCheckout}>
              Checkout
            </Button>
            <button
              type="button"
              onClick={closeCart}
              className="mt-4 w-full text-center text-caption text-muted-foreground hover:text-foreground"
            >
              Continue shopping
            </button>
          </div>
        </>
      )}
    </Overlay>
  );
}
