import Link from 'next/link';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { ActivityList } from '@/app/components/studio/ActivityList';
import { getStudioOverview } from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDate, formatPrice } from '@/app/lib/format';
import { LOW_STOCK_THRESHOLD } from '@/app/lib/stock';

export const metadata = { title: { absolute: 'Overview — Studio' } };

function Figure({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string | number;
  hint: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-2 font-serif text-h2 tabular-nums">{value}</p>
      <p className="mt-1 text-caption text-muted-foreground">{hint}</p>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block border border-border bg-background p-4 hover:border-foreground"
    >
      {body}
    </Link>
  ) : (
    <div className="border border-border bg-background p-4">{body}</div>
  );
}

export default async function OverviewPage() {
  await requireAdminPage('/admin');
  const { orders, catalogue, recentOrders, recentEvents } = await getStudioOverview();

  return (
    <>
      <StudioHeader title="Overview" description="Where the shop stands today." />

      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="eyebrow mb-3">
          Orders
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Figure
            label="Awaiting fulfilment"
            value={orders.awaiting}
            hint="Paid, not yet shipped"
            href="/admin/orders"
          />
          <Figure label="Shipped" value={orders.shipped} hint="On their way" />
          <Figure label="Delivered" value={orders.delivered} hint="Lifetime" />
          <Figure
            label="Revenue"
            value={formatPrice(orders.revenue)}
            hint={`${orders.kept} paid orders, incl. shipping; excludes cancelled and refunded`}
          />
        </div>
      </section>

      <section aria-labelledby="catalogue-heading" className="mt-8">
        <h2 id="catalogue-heading" className="eyebrow mb-3">
          Catalogue
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Figure
            label="On sale"
            value={catalogue.active}
            hint={`${catalogue.draft} drafts · ${catalogue.archived} archived`}
            href="/admin/products?status=active"
          />
          <Figure
            label="Low stock"
            value={catalogue.low}
            hint={`Variants on sale with 1–${LOW_STOCK_THRESHOLD} left`}
            href="/admin/products?stock=low"
          />
          <Figure
            label="Out of stock"
            value={catalogue.out}
            hint="Variants on sale with none left"
            href="/admin/products?stock=out"
          />
          <Figure
            label="Drafts"
            value={catalogue.draft}
            hint="Not visible in the shop"
            href="/admin/products?status=draft"
          />
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="recent-orders" className="border border-border bg-background p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent-orders" className="eyebrow">
              Recent orders
            </h2>
            <Link href="/admin/orders" className="link-underline text-caption">
              All orders
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="py-6 text-body-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {recentOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-body-sm">{order.customer || 'Customer'}</p>
                    <p className="text-caption text-muted-foreground">
                      {order.id.slice(0, 8).toUpperCase()} · {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <OrderStatus status={order.status} />
                    <span className="text-price tabular-nums">{formatPrice(order.total)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="recent-activity"
          className="border border-border bg-background p-4"
        >
          <h2 id="recent-activity" className="eyebrow mb-3">
            Recent activity
          </h2>
          <ActivityList events={recentEvents} />
        </section>
      </div>
    </>
  );
}
