import { cn } from '@/app/lib/utils';
import type { OrderStatus as Status } from '@/app/lib/order-status';

const NEUTRAL = 'border-border text-muted-foreground';
const TONES: Record<Status, string> = {
  delivered: 'border-success/40 text-success',
  processing: 'border-gold/50 text-gold',
  shipped: 'border-gold/50 text-gold',
  cancelled: 'border-destructive/40 text-destructive',
  refunded: NEUTRAL,
};

/** Status is communicated with type and a hairline, never a coloured pill. */
export function OrderStatus({ status, className }: { status: string; className?: string }) {
  const tone = TONES[status as Status] ?? NEUTRAL;

  return (
    <span
      className={cn(
        'inline-flex items-center border px-2.5 py-1 text-label font-medium uppercase',
        tone,
        className
      )}
    >
      {status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Pending'}
    </span>
  );
}
