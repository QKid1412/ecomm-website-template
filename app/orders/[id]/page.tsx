'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { EmptyState, Skeleton } from '@/app/components/ui/states';
import { useAuth } from '@/app/context/AuthContext';
import { formatDate, formatPrice } from '@/app/lib/format';
import { trackingUrl, type Tracking } from '@/app/lib/tracking';

interface OrderDetails {
  id: string;
  created_at: string;
  status: string;
  total: number;
  shipping: number;
  discount: { code: string; amount: number } | null;
  tracking: Tracking | null;
  shipping_address: Record<string, string> | null;
  payment_info: { method?: string; last4?: string; cardName?: string } | null;
  /** As recorded at purchase; `slug` is null once the product no longer has a page. */
  items: {
    product: { id: string | null; name: string; slug: string | null; imageUrl: string };
    variant: string;
    sku: string | null;
    quantity: number;
    price: number;
  }[];
}

/** Shipping addresses have been stored in more than one shape over time. */
function addressLines(address: Record<string, string> | null): string[] {
  if (!address) return [];

  const name =
    address.fullName || [address.firstName, address.lastName].filter(Boolean).join(' ') || '';
  const postal = address.postalCode || address.zipCode || '';
  const cityLine = [address.city, address.state, postal].filter(Boolean).join(', ');

  return [name, address.address, cityLine, address.country, address.phone, address.email].filter(
    (line): line is string => Boolean(line && line.trim())
  );
}

export default function OrderDetailsPage() {
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const { id } = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  // The server scopes the order to the session's user; another customer's
  // order id simply returns 404.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push(`/auth?redirectTo=${encodeURIComponent(`/orders/${String(id)}`)}`);
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch(`/api/orders/${String(id)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Order not found');

        const data = (await response.json()) as { order: OrderDetails };
        setOrder(data.order);
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        toast.error('We could not load this order');
        setOrder(null);
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [id, user, authLoading, router]);

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Order" title="Order details" />
        <div className="container-editorial section space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </>
    );
  }

  if (!order) {
    return (
      <>
        <PageHeader
          eyebrow="Order"
          title="Order not found"
          breadcrumbs={[
            { label: 'Home', href: '/' },
            { label: 'Orders', href: '/orders' },
            { label: 'Not found' },
          ]}
        />
        <div className="container-editorial">
          <EmptyState
            eyebrow="Missing"
            title="We could not find that order"
            description="It may belong to another account, or the link may be out of date."
            action={{ href: '/orders', label: 'All orders' }}
          />
        </div>
      </>
    );
  }

  const shipping = addressLines(order.shipping_address);
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const trackingLink = order.tracking ? trackingUrl(order.tracking) : null;
  const ref = order.id.slice(0, 8).toUpperCase();

  return (
    <>
      <PageHeader
        eyebrow={`Order ${ref}`}
        title="Order details"
        description={`Placed ${formatDate(order.created_at)}`}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Orders', href: '/orders' },
          { label: ref },
        ]}
      />

      <div className="container-editorial section">
        <OrderStatus status={order.status} />

        {order.tracking ? (
          <section className="mt-8 border border-border p-5" aria-labelledby="tracking-heading">
            <h2 id="tracking-heading" className="eyebrow text-foreground">
              Tracking
            </h2>
            <p className="mt-3 text-body">
              {order.tracking.carrier ? `${order.tracking.carrier} · ` : ''}
              <span className="tabular-nums">{order.tracking.number}</span>
            </p>
            {trackingLink ? (
              <a
                href={trackingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="link-underline mt-3 inline-block text-nav font-medium uppercase"
              >
                Track this parcel
                <span className="sr-only"> (opens the carrier&rsquo;s site in a new tab)</span>
              </a>
            ) : null}
          </section>
        ) : null}

        <div className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7 xl:col-span-8">
            <h2 className="eyebrow">Products</h2>
            <ul className="mt-5 divide-y divide-border border-b border-t border-border">
              {order.items.map((item, index) => (
                <li key={index} className="flex gap-5 py-6">
                  <Link
                    href={item.product.slug ? `/products/${item.product.slug}` : '/shop'}
                    className="media-frame aspect-product w-20 shrink-0"
                  >
                    <Image
                      src={item.product.imageUrl}
                      alt={item.product.name}
                      fill
                      sizes="80px"
                      className="object-cover object-center"
                    />
                  </Link>
                  <div className="flex flex-1 items-start justify-between gap-4">
                    <div>
                      <h3 className="font-serif text-h4">
                        {item.product.slug ? (
                          <Link href={`/products/${item.product.slug}`} className="link-underline">
                            {item.product.name}
                          </Link>
                        ) : (
                          item.product.name
                        )}
                      </h3>
                      <p className="mt-1 text-caption text-muted-foreground">
                        {[
                          item.variant,
                          `Quantity ${item.quantity}`,
                          `${formatPrice(item.price)} each`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <p className="shrink-0 text-price tabular-nums">
                      {formatPrice(item.price * item.quantity)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <aside className="space-y-10 lg:col-span-5 xl:col-span-4">
            <section className="rounded-md border border-border p-6 sm:p-8">
              <h2 className="eyebrow text-foreground">Summary</h2>
              <dl className="mt-6 space-y-3">
                <div className="flex items-baseline justify-between">
                  <dt className="text-body text-muted-foreground">Subtotal</dt>
                  <dd className="text-price tabular-nums">{formatPrice(subtotal)}</dd>
                </div>
                {order.discount ? (
                  <div className="flex items-baseline justify-between">
                    <dt className="text-body text-muted-foreground">
                      Discount <span className="font-mono text-caption">{order.discount.code}</span>
                    </dt>
                    <dd className="text-price tabular-nums">
                      −{formatPrice(order.discount.amount)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-baseline justify-between">
                  <dt className="text-body text-muted-foreground">Shipping</dt>
                  <dd className="text-price tabular-nums">
                    {order.shipping === 0 ? 'Free' : formatPrice(order.shipping)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-border pt-3">
                  <dt className="eyebrow text-foreground">Total paid</dt>
                  <dd className="text-price-lg tabular-nums">{formatPrice(order.total)}</dd>
                </div>
              </dl>

              {order.payment_info?.last4 ? (
                <p className="mt-5 text-caption text-muted-foreground">
                  Card ending {order.payment_info.last4}
                </p>
              ) : null}
            </section>

            {shipping.length > 0 ? (
              <section>
                <h2 className="eyebrow">Shipping to</h2>
                <address className="mt-4 space-y-1 text-body not-italic text-muted-foreground">
                  {shipping.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
              </section>
            ) : null}

            <Link
              href="/orders"
              className="link-underline inline-block text-nav font-medium uppercase"
            >
              Back to all orders
            </Link>
          </aside>
        </div>
      </div>
    </>
  );
}
