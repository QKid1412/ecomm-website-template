import Link from 'next/link';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { ColumnHeader, Pagination } from '@/app/components/studio/ListControls';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { Button } from '@/app/components/ui/button';
import { listStudioOrders, type OrderListQuery } from '@/app/db/queries/studio-fulfilment';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';
import { isOrderStatus, ORDER_STATUSES, type OrderStatus as Status } from '@/app/lib/order-status';
import {
  listHref,
  pageParam,
  searchParam,
  searchText,
  type Search,
} from '@/app/lib/studio/list-query';
import { cn } from '@/app/lib/utils';

export const metadata = { title: 'Orders' };

const PAGE_SIZE = 25;

const TAB_LABELS: Record<Status, string> = {
  processing: 'To ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

/** Query string → a validated query. With no status given, the queue opens on what to ship. */
function parseQuery(search: Search): OrderListQuery & { statusParam: string } {
  const status = searchParam(search, 'status');
  return {
    q: searchText(search),
    status: isOrderStatus(status) ? status : status === 'all' ? undefined : 'processing',
    statusParam: isOrderStatus(status) || status === 'all' ? status : 'processing',
    page: pageParam(search),
    pageSize: PAGE_SIZE,
  };
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage('/admin/orders');
  const query = parseQuery(await searchParams);
  const { items, total, byStatus, all } = await listStudioOrders(query);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (changes: Record<string, string | number | undefined>) =>
    listHref('/admin/orders', {
      q: query.q,
      status: query.statusParam,
      page: query.page,
      ...changes,
    });

  const tabs: { key: string; label: string; count: number }[] = [
    ...ORDER_STATUSES.map((status) => ({
      key: status,
      label: TAB_LABELS[status],
      count: byStatus[status],
    })),
    { key: 'all', label: 'All', count: all },
  ];

  return (
    <>
      <StudioHeader
        title="Orders"
        description={`Open an order to ship it with tracking, add notes, cancel or refund. ${pluralize(total, 'order')} ${query.q ? 'match' : 'here'}.`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Orders' }]}
      />

      <nav aria-label="Order status" className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        {tabs.map((tab) => {
          const active = query.statusParam === tab.key;
          return (
            <Link
              key={tab.key}
              href={href({ status: tab.key, page: 1 })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 text-nav font-medium uppercase transition-colors duration-base',
                active
                  ? 'text-foreground underline underline-offset-8'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
              <span className="text-caption tabular-nums text-muted-foreground">{tab.count}</span>
            </Link>
          );
        })}
      </nav>

      <form
        method="get"
        action="/admin/orders"
        role="search"
        className="mb-4 flex flex-wrap gap-3 border border-border bg-background p-3"
      >
        <label className="sr-only" htmlFor="q">
          Search orders
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder="Order number, email or name"
          className="h-10 min-w-0 flex-1 border border-input bg-background px-3 text-body-sm"
        />
        <input type="hidden" name="status" value={query.statusParam} />
        <Button type="submit" variant="outline" className="h-10">
          Search
        </Button>
        {query.q ? (
          <Link
            href={href({ q: undefined, page: 1 })}
            className="self-center text-caption link-underline"
          >
            Clear
          </Link>
        ) : null}
      </form>

      {items.length === 0 ? (
        <div className="border border-border bg-background px-6 py-16 text-center">
          <p className="font-serif text-h4">
            {query.q
              ? 'No orders match'
              : `No ${TAB_LABELS[query.status ?? 'processing'].toLowerCase()} orders`}
          </p>
          <p className="mt-2 text-body-sm text-muted-foreground">
            {query.q
              ? 'Try the order number from the receipt, or the customer’s email.'
              : query.status === 'processing'
                ? 'Everything paid for has been shipped.'
                : 'Choose another status above.'}
          </p>
        </div>
      ) : (
        <>
          {/* Phones: one compact card per order; the full table from the small breakpoint up. */}
          <ul className="divide-y divide-border border border-border bg-background sm:hidden">
            {items.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="flex items-start justify-between gap-3 px-3 py-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body-sm font-medium">
                      {order.customer}
                    </span>
                    <span className="block text-caption tabular-nums text-muted-foreground">
                      {order.id.slice(0, 8).toUpperCase()} · {formatDate(order.createdAt)} ·{' '}
                      {pluralize(order.units, 'item')}
                    </span>
                    {(order.status === 'cancelled' || order.status === 'refunded') &&
                    !order.refunded ? (
                      <span className="block text-caption text-destructive">
                        Refund not recorded
                      </span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <OrderStatus status={order.status} />
                    <span className="text-body-sm tabular-nums">{formatPrice(order.total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto border border-border bg-background sm:block">
            <table className="w-full min-w-[48rem] border-collapse text-body-sm">
              <thead className="border-b border-border bg-surface-muted/50">
                <tr>
                  <ColumnHeader>Order</ColumnHeader>
                  <ColumnHeader>Customer</ColumnHeader>
                  <ColumnHeader>Items</ColumnHeader>
                  <ColumnHeader>Status</ColumnHeader>
                  <ColumnHeader align="text-right">Total</ColumnHeader>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((order) => (
                  <tr key={order.id} className="align-top hover:bg-surface-muted/40">
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-medium tabular-nums link-underline"
                      >
                        {order.id.slice(0, 8).toUpperCase()}
                      </Link>
                      <span className="block text-caption text-muted-foreground">
                        {formatDate(order.createdAt)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {order.customer}
                      <span className="block text-caption text-muted-foreground">
                        {[order.email, order.shipTo].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td className="max-w-[22rem] px-3 py-3">
                      <span className="line-clamp-2">{order.lines}</span>
                      <span className="block text-caption text-muted-foreground">
                        {pluralize(order.units, 'item')}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <OrderStatus status={order.status} />
                      {(order.status === 'cancelled' || order.status === 'refunded') &&
                      !order.refunded ? (
                        <span className="mt-1 block text-caption text-destructive">
                          Refund not recorded
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {formatPrice(order.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Pagination page={query.page} pages={pages} href={(page) => href({ page })} />
    </>
  );
}
