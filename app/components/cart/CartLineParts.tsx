import { formatPrice } from '@/app/lib/format';
import { freeShippingRemaining, type StoreSettings } from '@/app/lib/settings';
import type { CartItem } from '@/app/lib/store';

/** What stops a bag line from being bought as it stands, or null. */
export function lineProblem(item: CartItem): string | null {
  if (item.variant.stock <= 0) return 'No longer available. Remove it to check out.';
  if (item.quantity > item.variant.stock) {
    return `Only ${item.variant.stock} available. Lower the quantity to check out.`;
  }
  return null;
}

/** The most a shopper can set a line to: its live stock (at least 1, so the stepper still works). */
export const lineMax = (item: CartItem) => Math.max(item.variant.stock, 1);

export const bagBlocked = (cart: CartItem[]) => cart.some((item) => lineProblem(item) !== null);

export function LineProblem({ item }: { item: CartItem }) {
  const problem = lineProblem(item);
  return problem ? (
    <p role="status" className="mt-1 text-caption text-destructive">
      {problem}
    </p>
  ) : null;
}

/**
 * Progress towards free shipping, as text and a hairline bar. Shows nothing when the store never
 * ships free or always does.
 */
export function FreeShippingProgress({
  subtotal,
  rule,
}: {
  subtotal: number;
  rule: StoreSettings['shipping'];
}) {
  if (rule.freeFromCents === null || rule.flatRateCents === 0) return null;
  const threshold = rule.freeFromCents / 100;
  const remaining = freeShippingRemaining(Math.round(subtotal * 100), rule) / 100;
  const progress = threshold > 0 ? Math.min(1, subtotal / threshold) : 1;
  return (
    <div>
      <p className="text-caption text-muted-foreground">
        {remaining > 0
          ? `${formatPrice(remaining)} away from free shipping.`
          : 'Free shipping applied.'}
      </p>
      <div
        className="mt-2 h-px w-full bg-border"
        role="progressbar"
        aria-label="Progress towards free shipping"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-px bg-foreground" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
