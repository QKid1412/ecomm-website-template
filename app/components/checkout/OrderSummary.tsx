import Image from 'next/image';

import { formatPrice } from '@/app/lib/format';
import { describeVariant } from '@/app/lib/variants';
import type { CartItem } from '@/app/lib/store';
import { getProductImage } from '@/app/lib/utils';

export function OrderSummary({
  cart,
  subtotal,
  discount = null,
  shipping,
  total,
  codeField,
}: {
  cart: CartItem[];
  subtotal: number;
  discount?: { code: string; amount: number } | null;
  shipping: number;
  total: number;
  /** The discount code form, shown above the totals. */
  codeField?: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-border p-6 sm:p-8 lg:sticky lg:top-8">
      <h2 className="eyebrow text-foreground">Your order</h2>

      <ul className="mt-6 divide-y divide-border border-b border-t border-border">
        {cart.map((item) => (
          <li key={item.variant.id} className="flex gap-4 py-4">
            <span className="media-frame aspect-product w-14 shrink-0">
              <Image
                src={getProductImage(item.product)}
                alt=""
                fill
                sizes="56px"
                className="object-cover object-center"
              />
            </span>
            <span className="flex min-w-0 flex-1 items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-body-sm">{item.product.name}</span>
                <span className="block text-caption text-muted-foreground">
                  {[describeVariant(item.product, item.variant), `Quantity ${item.quantity}`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-price tabular-nums">
                {formatPrice(item.variant.price * item.quantity)}
              </span>
            </span>
          </li>
        ))}
      </ul>

      {codeField ? <div className="mt-6">{codeField}</div> : null}

      <dl className="mt-6 space-y-3">
        <div className="flex items-baseline justify-between">
          <dt className="text-body text-muted-foreground">Subtotal</dt>
          <dd className="text-price tabular-nums">{formatPrice(subtotal)}</dd>
        </div>
        {discount ? (
          <div className="flex items-baseline justify-between">
            <dt className="text-body text-muted-foreground">
              Discount <span className="font-mono text-caption">{discount.code}</span>
            </dt>
            <dd className="text-price tabular-nums">−{formatPrice(discount.amount)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between">
          <dt className="text-body text-muted-foreground">Shipping</dt>
          <dd className="text-price tabular-nums">
            {shipping === 0 ? 'Free' : formatPrice(shipping)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-border pt-3">
          <dt className="eyebrow text-foreground">Total</dt>
          <dd className="text-price-lg tabular-nums">{formatPrice(total)}</dd>
        </div>
      </dl>

      <p className="mt-6 text-caption text-muted-foreground">
        Payments are processed by Stripe. Card details never reach our servers.
      </p>
    </div>
  );
}
