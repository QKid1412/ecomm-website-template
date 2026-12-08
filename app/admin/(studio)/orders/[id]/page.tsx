import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { ActivityList } from '@/app/components/studio/ActivityList';
import { OrderFulfilment, OrderNoteForm } from '@/app/components/studio/OrderFulfilment';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getStudioOrder } from '@/app/db/queries/studio-fulfilment';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDateTime, formatPrice } from '@/app/lib/format';
import { isUuid } from '@/app/lib/validation';

export const metadata = { title: 'Order' };

type Address = Partial<
  Record<
    'fullName' | 'email' | 'phone' | 'address' | 'city' | 'state' | 'postalCode' | 'country',
    string
  >
>;

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`border border-border bg-background p-4 ${className ?? ''}`}>
      <h2 className="eyebrow mb-3">{title}</h2>
      {children}
    </section>
  );
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/orders/${id}`);
  if (!isUuid(id)) notFound();
  const order = await getStudioOrder(id);
  if (!order) notFound();

  const ref = order.id.slice(0, 8).toUpperCase();
  const to = (order.shipping_address ?? {}) as Address;
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const email = to.email || order.customer_email || null;

  return (
    <>
      <StudioHeader
        title={`Order ${ref}`}
        description={`Placed ${formatDateTime(order.created_at)} by ${order.customer_name || to.fullName || 'a customer'}.`}
        breadcrumbs={[
          { label: 'Studio', href: '/admin' },
          { label: 'Orders', href: '/admin/orders' },
          { label: ref },
        ]}
        actions={<OrderStatus status={order.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel title="Items">
            <ul className="divide-y divide-border">
              {order.items.map((item, index) => (
                <li key={index} className="flex gap-3 py-3">
                  <span className="media-frame relative block aspect-square w-14 shrink-0">
                    <Image
                      src={item.product.imageUrl}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </span>
                  <div className="min-w-0 flex-1 text-body-sm">
                    {item.product.id ? (
                      <Link
                        href={`/admin/products/${item.product.id}`}
                        className="font-medium link-underline"
                      >
                        {item.product.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.product.name}</span>
                    )}
                    <p className="text-caption text-muted-foreground">
                      {[item.variant, item.sku ? `SKU ${item.sku}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'One variant'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-body-sm tabular-nums">
                    <p>
                      {item.quantity} × {formatPrice(item.price)}
                    </p>
                    <p className="text-price">{formatPrice(item.quantity * item.price)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-body-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Items</dt>
                <dd>{formatPrice(subtotal)}</dd>
              </div>
              {order.discount ? (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    Discount <span className="font-mono">{order.discount.code}</span>
                  </dt>
                  <dd>−{formatPrice(order.discount.amount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Shipping</dt>
                <dd>{order.shipping === 0 ? 'Free' : formatPrice(order.shipping)}</dd>
              </div>
              <div className="flex justify-between font-medium">
                <dt>Total charged</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
              {order.refunded > 0 ? (
                <div className="flex justify-between text-destructive">
                  <dt>Refunded</dt>
                  <dd>−{formatPrice(order.refunded)}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-2 text-caption text-muted-foreground">
              Names, options and prices as they were when the order was paid.
            </p>
          </Panel>

          <Panel title="Fulfilment">
            {order.tracking || order.shipped_at || order.delivered_at ? (
              <dl className="mb-4 space-y-1 text-body-sm">
                {order.tracking ? (
                  <div>
                    <dt className="inline text-muted-foreground">Tracking: </dt>
                    <dd className="inline font-medium">
                      {order.tracking.carrier ? `${order.tracking.carrier} ` : ''}
                      {order.tracking.number}
                    </dd>
                  </div>
                ) : null}
                {order.shipped_at ? (
                  <div>
                    <dt className="inline text-muted-foreground">Shipped: </dt>
                    <dd className="inline">{formatDateTime(order.shipped_at)}</dd>
                  </div>
                ) : null}
                {order.delivered_at ? (
                  <div>
                    <dt className="inline text-muted-foreground">Delivered: </dt>
                    <dd className="inline">{formatDateTime(order.delivered_at)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            <OrderFulfilment
              orderId={order.id}
              status={order.status}
              refunded={Boolean(order.refundId)}
              total={order.total}
              email={email}
              tracking={order.tracking}
            />
          </Panel>

          <Panel title="History">
            <OrderNoteForm orderId={order.id} />
            <div className="mt-4 border-t border-border">
              <ActivityList events={order.events} empty="No changes since the order was placed." />
            </div>
            <p className="border-t border-border pt-3 text-caption text-muted-foreground">
              {formatDateTime(order.created_at)} · Order placed and paid
            </p>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <p className="text-body-sm">{order.customer_name || to.fullName || '—'}</p>
            {email ? (
              <a href={`mailto:${email}`} className="text-body-sm link-underline">
                {email}
              </a>
            ) : null}
            {to.phone ? <p className="text-body-sm">{to.phone}</p> : null}
            {order.userId ? (
              <Link
                href={`/admin/customers/${order.userId}`}
                className="mt-2 block text-caption link-underline"
              >
                Customer’s account and orders
              </Link>
            ) : (
              <p className="mt-2 text-caption text-muted-foreground">Account deleted</p>
            )}
          </Panel>

          <Panel title="Ship to">
            <address className="text-body-sm not-italic">
              {to.fullName ? <span className="block">{to.fullName}</span> : null}
              {to.address ? <span className="block">{to.address}</span> : null}
              <span className="block">
                {[to.city, to.state, to.postalCode].filter(Boolean).join(', ')}
              </span>
              {to.country ? <span className="block">{to.country}</span> : null}
            </address>
          </Panel>

          <Panel title="Payment">
            <dl className="space-y-2 text-body-sm">
              <div>
                <dt className="text-caption text-muted-foreground">Stripe payment</dt>
                <dd className="break-all font-mono text-caption">{order.paymentIntentId ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">Refund</dt>
                <dd className="break-all font-mono text-caption">
                  {order.refundId ?? (order.status === 'refunded' ? 'At checkout' : 'None')}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">Last changed</dt>
                <dd>{formatDateTime(order.updatedAt)}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}
