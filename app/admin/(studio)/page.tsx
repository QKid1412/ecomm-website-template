import Link from 'next/link';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { ActivityList } from '@/app/components/studio/ActivityList';
import { StudioFigure } from '@/app/components/studio/ListControls';
import { SetupChecklist } from '@/app/components/studio/SetupChecklist';
import { getStudioOverview, OVERVIEW_WINDOW_DAYS } from '@/app/db/queries/studio';
import { getSetupProgress } from '@/app/db/queries/studio-setup';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';

export const metadata = { title: { absolute: 'Overview — Studio' } };

export default async function OverviewPage() {
  await requireAdminPage('/admin');
  const [
    { orders, catalogue, lowStock, recentOrders, bestSellers, recentEvents, openMessages },
    setup,
  ] = await Promise.all([getStudioOverview(), getSetupProgress()]);

  return (
    <>
      <StudioHeader title="Overview" description="Where the store stands today." />

      {setup.remaining > 0 || setup.setupTokenLeft ? (
        <SetupChecklist
          steps={setup.steps}
          emptyCatalogue={setup.emptyCatalogue}
          setupTokenLeft={setup.setupTokenLeft}
        />
      ) : null}

      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="eyebrow mb-3">
          Orders
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StudioFigure
            label="Awaiting fulfilment"
            value={orders.awaiting}
            hint="Paid, not yet shipped"
            href="/admin/orders"
          />
          <StudioFigure
            label="Shipped"
            value={orders.shipped}
            hint="On their way"
            href="/admin/orders?status=shipped"
          />
          <StudioFigure label="Delivered" value={orders.delivered} hint="All time" />
          <StudioFigure
            label="Messages"
            value={openMessages}
            hint="Open contact messages"
            href="/admin/messages"
          />
          <StudioFigure
            label={`Revenue, ${OVERVIEW_WINDOW_DAYS} days`}
            value={formatPrice(orders.recentRevenue)}
            hint={`${pluralize(orders.recentKept, 'paid order')} placed in the last ${OVERVIEW_WINDOW_DAYS} days`}
          />
          <StudioFigure
            label="Revenue, all time"
            value={formatPrice(orders.revenue)}
            hint={`${pluralize(orders.kept, 'paid order')}${orders.partialRefunds ? `, less ${formatPrice(orders.partialRefunds)} partly refunded` : ''}`}
          />
        </div>
        <p className="mt-2 text-caption text-muted-foreground">
          Revenue is what customers paid, including shipping and after discounts, on orders that
          were not cancelled or refunded, less partial refunds made in Stripe. Stripe fees and taxes
          are not deducted.
        </p>
      </section>

      <section aria-labelledby="catalogue-heading" className="mt-8">
        <h2 id="catalogue-heading" className="eyebrow mb-3">
          Catalogue
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StudioFigure
            label="On sale"
            value={catalogue.active}
            hint={`${catalogue.draft} drafts · ${catalogue.archived} archived`}
            href="/admin/products?status=active"
          />
          <StudioFigure
            label="Low stock"
            value={catalogue.low}
            hint={
              lowStock > 0
                ? `Variants on sale with 1–${lowStock} left`
                : 'Low-stock warning is off (Settings)'
            }
            href="/admin/inventory?stock=low"
          />
          <StudioFigure
            label="Out of stock"
            value={catalogue.out}
            hint="Variants on sale with none left"
            href="/admin/inventory?stock=out"
          />
          <StudioFigure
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
            <Link href="/admin/orders?status=all" className="link-underline text-caption">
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
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="block truncate text-body-sm link-underline"
                    >
                      {order.customer || 'Customer'}
                    </Link>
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

        <section aria-labelledby="best-sellers" className="border border-border bg-background p-4">
          <h2 id="best-sellers" className="eyebrow mb-3">
            Best sellers, {OVERVIEW_WINDOW_DAYS} days
          </h2>
          {bestSellers.length === 0 ? (
            <p className="py-6 text-body-sm text-muted-foreground">
              Nothing sold in the last {OVERVIEW_WINDOW_DAYS} days.
            </p>
          ) : (
            <ol className="divide-y divide-border">
              {bestSellers.map((item) => (
                <li
                  key={`${item.productId ?? 'deleted'}-${item.name}`}
                  className="flex items-center justify-between gap-3 py-3 text-body-sm"
                >
                  {item.productId ? (
                    <Link
                      href={`/admin/products/${item.productId}`}
                      className="min-w-0 truncate link-underline"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    <span className="min-w-0 truncate">{item.name}</span>
                  )}
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {pluralize(item.units, 'unit')} · {formatPrice(item.sales)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-caption text-muted-foreground">
            Units on orders that were not cancelled or refunded, at the price paid before discounts.
          </p>
        </section>

        <section
          aria-labelledby="recent-activity"
          className="border border-border bg-background p-4 lg:col-span-2"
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
