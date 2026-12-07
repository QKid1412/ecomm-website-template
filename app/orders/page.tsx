'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { EmptyState, Skeleton } from '@/app/components/ui/states';
import { useAuth } from '@/app/context/AuthContext';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';

/** As recorded at purchase. */
interface OrderItem {
  product: { id: string | null; name: string; slug: string | null; imageUrl: string };
  variant: string;
  quantity: number;
  price: number;
}

interface Order {
  id: string;
  created_at: string;
  status: string;
  total: number;
  items: OrderItem[];
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // Orders come from the server, which scopes them to the session's user.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/auth?redirectTo=%2Forders');
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch('/api/orders', { signal: controller.signal });
        if (!response.ok) throw new Error('Could not load orders');

        const data = (await response.json()) as { orders?: Order[] };
        setOrders(data.orders ?? []);
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        toast.error('We could not load your orders. Please try again shortly.');
        setOrders([]);
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [user, authLoading, router]);

  return (
    <>
      <PageHeader
        eyebrow="Orders"
        title="Your orders"
        description="Every order you have placed, newest first."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Orders' }]}
      />

      <div className="container-editorial section">
        {loading ? (
          <div className="space-y-6">
            {Array.from({ length: 2 }).map((_, index) => (
              <Skeleton key={index} className="h-40 w-full" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            eyebrow="No orders"
            title="Nothing ordered yet"
            description="When you place an order it will appear here, with tracking and a full receipt."
            action={{ href: '/shop', label: 'Shop all products' }}
          />
        ) : (
          <ul className="space-y-6">
            {orders.map((order) => (
              <li key={order.id} className="border border-border">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-5">
                  <div>
                    <p className="eyebrow">Order {order.id.slice(0, 8)}</p>
                    <p className="mt-2 text-body-sm text-muted-foreground">
                      Placed {formatDate(order.created_at)} ·{' '}
                      {pluralize(order.items.length, 'item')}
                    </p>
                  </div>
                  <OrderStatus status={order.status} />
                </div>

                <div className="px-6 py-6">
                  <ul className="flex flex-wrap gap-4">
                    {order.items.slice(0, 5).map((item, index) => (
                      <li key={index} className="flex items-center gap-3">
                        <span className="media-frame aspect-square w-14 shrink-0">
                          <Image
                            src={item.product.imageUrl}
                            alt=""
                            fill
                            sizes="56px"
                            className="object-cover object-center"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block max-w-[18ch] truncate text-body-sm">
                            {item.product.name}
                          </span>
                          <span className="block text-caption text-muted-foreground">
                            {item.variant ? `${item.variant} · ` : ''}× {item.quantity}
                          </span>
                        </span>
                      </li>
                    ))}
                    {order.items.length > 5 ? (
                      <li className="self-center text-caption text-muted-foreground">
                        + {order.items.length - 5} more
                      </li>
                    ) : null}
                  </ul>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
                    <p className="text-body-sm text-muted-foreground">
                      Total{' '}
                      <span className="text-price tabular-nums text-foreground">
                        {formatPrice(order.total)}
                      </span>
                    </p>
                    <Link
                      href={`/orders/${order.id}`}
                      className="group inline-flex items-center gap-2 text-nav font-medium uppercase"
                    >
                      <span className="link-underline">View details</span>
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 transition-transform duration-base ease-editorial group-hover:translate-x-1"
                      />
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
