'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { toast } from 'sonner';

import { formatPrice } from '@/app/lib/format';
import { useStore } from '@/app/lib/store';
import type { Product } from '@/app/lib/types';
import { findVariant } from '@/app/lib/variants';
import { useUIStore } from '@/app/lib/ui-store';
import { cn } from '@/app/lib/utils';
import { QuantityStepper } from '@/app/components/ui/quantity-stepper';
import { StockAlertButton } from '@/app/components/product/StockAlertButton';
import { WishlistButton } from '@/app/components/product/WishlistButton';
import { Button } from '@/app/components/ui/button';
import { useSettings } from '@/app/components/SettingsProvider';

/** The distinct values of option `index` across the active variants, in variant order. */
const optionValues = (product: Product, index: number) => [
  ...new Set(
    product.variants.flatMap((variant) => {
      const value = index === 0 ? variant.option1 : variant.option2;
      return value ? [value] : [];
    })
  ),
];

const optionOf = (variant: Product['variants'][number], index: number) =>
  index === 0 ? variant.option1 : variant.option2;

/**
 * Whether choosing `value` for option `index` leads to anything in stock: with the other choice
 * kept where that combination exists, otherwise with any.
 */
function valueInStock(product: Product, chosen: (string | null)[], index: number, value: string) {
  const withValue = product.variants.filter((variant) => optionOf(variant, index) === value);
  const other = 1 - index;
  const matching = withValue.filter(
    (variant) => chosen[other] === null || optionOf(variant, other) === chosen[other]
  );
  return (matching.length > 0 ? matching : withValue).some((variant) => variant.stock > 0);
}

export function ProductPurchase({ product }: { product: Product }) {
  const addToCart = useStore((state) => state.addToCart);
  const openCart = useUIStore((state) => state.openCart);
  const lowStockThreshold = useSettings().inventory.lowStockThreshold;

  const [quantity, setQuantity] = useState(1);
  // Starts on the first variant (in stock first), so the panel always shows a real price.
  const [chosen, setChosen] = useState<(string | null)[]>(() => {
    const first =
      product.variants.find((variant) => variant.stock > 0) ?? product.variants[0] ?? null;
    return [first?.option1 ?? null, first?.option2 ?? null];
  });
  const variant = findVariant(product, chosen);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const inlineRef = useRef<HTMLDivElement>(null);

  const stock = variant?.stock ?? 0;
  const soldOut = stock <= 0;
  const price = variant?.price ?? product.price;

  /** Picking a value keeps the other choice if that combination exists, else the first that does. */
  const choose = (index: number, value: string) => {
    const next = [...chosen];
    next[index] = value;
    if (!findVariant(product, next)) {
      const fallback = product.variants.find(
        (candidate) => (index === 0 ? candidate.option1 : candidate.option2) === value
      );
      if (fallback) {
        next[0] = fallback.option1;
        next[1] = fallback.option2;
      }
    }
    setChosen(next);
    setQuantity(1);
  };
  const lowStock = !soldOut && stock <= lowStockThreshold;

  // The mobile bar only appears once the real button has scrolled away.
  useEffect(() => {
    const node = inlineRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { rootMargin: '-80px 0px 0px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const handleAdd = async () => {
    if (soldOut || !variant) return;

    // Never beyond stock, counting what is already in the bag.
    const added = addToCart(product, variant, quantity);
    if (added === 0) {
      toast.error(`Your bag already holds all ${stock} available`);
      return;
    }
    toast.success(
      added === 1
        ? `${product.name} added to your bag`
        : `${added} × ${product.name} added to your bag`
    );
    openCart();
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: product.name,
          text: product.description,
          url: window.location.href,
        });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied to clipboard');
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        toast.error('Could not share this product');
      }
    }
  };

  return (
    <>
      <div ref={inlineRef} className="space-y-5">
        {product.options.map((name, index) => (
          <fieldset key={name}>
            <legend className="eyebrow">
              {name}
              {chosen[index] ? (
                <span className="ml-2 normal-case tracking-normal text-foreground">
                  {chosen[index]}
                </span>
              ) : null}
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {optionValues(product, index).map((value) => {
                const available = valueInStock(product, chosen, index, value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={chosen[index] === value}
                    aria-label={available ? undefined : `${value}, sold out`}
                    onClick={() => choose(index, value)}
                    className={cn(
                      'min-h-11 min-w-[3rem] rounded-md border px-4 py-2 text-body-sm transition-colors duration-base',
                      chosen[index] === value
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border hover:border-foreground',
                      available ? null : 'line-through decoration-1',
                      !available && chosen[index] !== value ? 'text-muted-foreground' : null
                    )}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        {product.options.length > 0 ? (
          <p className="text-price tabular-nums">{formatPrice(price)}</p>
        ) : null}

        <p
          className={cn(
            'text-caption',
            soldOut ? 'text-destructive' : lowStock ? 'text-gold' : 'text-muted-foreground'
          )}
        >
          {soldOut ? (
            'Currently sold out'
          ) : lowStock ? (
            `Only ${stock} left`
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
              In stock, ready to ship
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <QuantityStepper
            label={product.name}
            value={quantity}
            onChange={setQuantity}
            max={Math.max(stock, 1)}
            disabled={soldOut}
          />

          <Button size="lg" className="min-w-[13rem] flex-1" disabled={soldOut} onClick={handleAdd}>
            {soldOut ? 'Sold out' : 'Add to bag'}
          </Button>
        </div>

        {soldOut && variant ? (
          <StockAlertButton productId={product.id} variantId={variant.id} />
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <WishlistButton
            productId={product.id}
            productName={product.name}
            withLabel
            className="flex-1"
          />
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 border border-border px-5 text-nav font-medium uppercase text-foreground transition-colors duration-base ease-soft hover:border-foreground"
          >
            <Share2 aria-hidden="true" className="h-4 w-4" />
            Share
          </button>
        </div>
      </div>

      {/* Mobile purchase bar */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-header border-t border-border bg-background/95 backdrop-blur-[6px] transition-transform duration-base ease-editorial md:hidden',
          showStickyBar ? 'translate-y-0' : 'translate-y-full'
        )}
        aria-hidden={!showStickyBar}
      >
        <div className="container-editorial flex items-center gap-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-[1rem] leading-tight">{product.name}</p>
            <p className="text-caption tabular-nums text-muted-foreground">{formatPrice(price)}</p>
          </div>
          <Button
            disabled={soldOut}
            onClick={handleAdd}
            tabIndex={showStickyBar ? 0 : -1}
            className="shrink-0"
          >
            {soldOut ? 'Sold out' : 'Add to bag'}
          </Button>
        </div>
      </div>
    </>
  );
}
