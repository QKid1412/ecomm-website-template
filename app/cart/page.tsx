'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import {
  FreeShippingProgress,
  LineProblem,
  bagBlocked,
  lineMax,
} from '@/app/components/cart/CartLineParts';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { useAuth } from '@/app/context/AuthContext';
import { QuantityStepper } from '@/app/components/ui/quantity-stepper';
import { EmptyState } from '@/app/components/ui/states';
import { useSettings } from '@/app/components/SettingsProvider';
import { shippingFor } from '@/app/lib/settings';
import { formatPrice, pluralize } from '@/app/lib/format';
import { describeVariant } from '@/app/lib/variants';
import { useStore } from '@/app/lib/store';
import { getProductImage } from '@/app/lib/utils';
import { Button } from '@/app/components/ui/button';

export default function CartPage() {
  const { cart, removeFromCart, updateQuantity, refreshCart } = useStore();
  const { user, loading } = useAuth();
  const [mounted, setMounted] = useState(false);

  // The cart is persisted to storage, so hold render until after hydration.
  useEffect(() => setMounted(true), []);

  // Prices and stock may have changed since the products were added.
  useEffect(() => {
    if (!loading) void refreshCart(Boolean(user));
  }, [loading, user, refreshCart]);

  const subtotal = cart.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const rule = useSettings().shipping;
  const shipping = shippingFor(Math.round(subtotal * 100), rule) / 100;

  if (!mounted) {
    return (
      <>
        <PageHeader
          eyebrow="Your bag"
          title="Your bag"
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Bag' }]}
        />
        <div className="container-editorial section" aria-busy="true" />
      </>
    );
  }

  if (cart.length === 0) {
    return (
      <>
        <PageHeader
          eyebrow="Your bag"
          title="Your bag"
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Bag' }]}
        />
        <div className="container-editorial">
          <EmptyState
            eyebrow="Empty"
            title="Nothing in your bag yet"
            description="Products you add will wait here. Start with the collections, or see everything at once."
            action={{ href: '/shop', label: 'Shop all products' }}
            secondaryAction={{ href: '/collections', label: 'Browse collections' }}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Your bag"
        title="Your bag"
        meta={pluralize(itemCount, 'item')}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Bag' }]}
      />

      <div className="container-editorial section">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7 xl:col-span-8">
            <ul className="divide-y divide-border border-b border-t border-border">
              {cart.map((item) => (
                <li key={item.variant.id} className="flex gap-5 py-8 sm:gap-8">
                  <Link
                    href={`/products/${item.product.slug}`}
                    className="media-frame aspect-product w-24 shrink-0 sm:w-32"
                  >
                    <Image
                      src={getProductImage(item.product)}
                      alt={item.product.name}
                      fill
                      sizes="128px"
                      className="object-cover object-center"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-5">
                    <div>
                      {item.product.categories?.name ? (
                        <p className="eyebrow">{item.product.categories.name}</p>
                      ) : null}
                      <div className="mt-1.5 flex items-start justify-between gap-4">
                        <h2 className="font-serif text-h4">
                          <Link href={`/products/${item.product.slug}`} className="link-underline">
                            {item.product.name}
                          </Link>
                        </h2>
                        <p className="shrink-0 text-price tabular-nums">
                          {formatPrice(item.variant.price * item.quantity)}
                        </p>
                      </div>
                      <p className="mt-1 text-caption tabular-nums text-muted-foreground">
                        {[
                          describeVariant(item.product, item.variant),
                          `${formatPrice(item.variant.price)} each`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <LineProblem item={item} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <QuantityStepper
                        size="sm"
                        label={item.product.name}
                        value={item.quantity}
                        max={lineMax(item)}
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

            <Link
              href="/shop"
              className="link-underline mt-8 inline-block text-nav font-medium uppercase"
            >
              Continue shopping
            </Link>
          </div>

          <aside className="lg:col-span-5 xl:col-span-4">
            <div className="border border-border p-6 sm:p-8 lg:sticky lg:top-[calc(var(--header-h)+2rem)]">
              <h2 className="eyebrow text-foreground">Summary</h2>

              <dl className="mt-6 space-y-3">
                <div className="flex items-baseline justify-between">
                  <dt className="text-body text-muted-foreground">Subtotal</dt>
                  <dd className="text-price tabular-nums">{formatPrice(subtotal)}</dd>
                </div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-body text-muted-foreground">Shipping</dt>
                  <dd className="text-price tabular-nums">
                    {shipping === 0 ? 'Complimentary' : formatPrice(shipping)}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 border-t border-border pt-6">
                <div className="flex items-baseline justify-between">
                  <span className="eyebrow text-foreground">Total</span>
                  <span className="text-price-lg tabular-nums">
                    {formatPrice(subtotal + shipping)}
                  </span>
                </div>
                <div className="mt-4">
                  <FreeShippingProgress subtotal={subtotal} rule={rule} />
                </div>
              </div>

              {bagBlocked(cart) ? (
                <>
                  <Button full size="lg" className="mt-8" disabled>
                    Proceed to checkout
                  </Button>
                  <p role="status" className="mt-3 text-caption text-destructive">
                    Some items in your bag need attention first.
                  </p>
                </>
              ) : (
                <Button asChild full size="lg" className="mt-8">
                  <Link href="/checkout">Proceed to checkout</Link>
                </Button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
