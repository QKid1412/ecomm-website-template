import Link from 'next/link';
import { notFound } from 'next/navigation';

import { OrderStatus } from '@/app/components/orders/OrderStatus';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getStudioCustomer } from '@/app/db/queries/studio-customers';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';
import { isUuid } from '@/app/lib/validation';

export const metadata = { title: 'Customer' };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/customers/${id}`);
  if (!isUuid(id)) notFound();
  const customer = await getStudioCustomer(id);
  if (!customer) notFound();

  const details: [string, string][] = [
    ['Email', `${customer.email}${customer.verified ? '' : ' (not confirmed)'}`],
    ['Joined', formatDate(customer.joinedAt)],
    ...(customer.phone ? ([['Phone', customer.phone]] as [string, string][]) : []),
    ...(customer.place ? ([['Location', customer.place]] as [string, string][]) : []),
    ...(customer.admin ? ([['Studio', 'Has studio access']] as [string, string][]) : []),
  ];

  return (
    <>
      <StudioHeader
        title={customer.name || customer.email}
        description={`${pluralize(customer.stats.orders, 'order')} · ${formatPrice(customer.stats.spent)} spent`}
        breadcrumbs={[
          { label: 'Studio', href: '/admin' },
          { label: 'Customers', href: '/admin/customers' },
          { label: customer.name || customer.email },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="customer-orders" className="min-w-0">
          <h2 id="customer-orders" className="eyebrow mb-3 text-foreground">
            Orders
          </h2>
          {customer.orders.length === 0 ? (
            <p className="border border-border bg-background px-4 py-8 text-center text-body-sm text-muted-foreground">
              No orders yet.
            </p>
          ) : (
            <ul className="divide-y divide-border border border-border bg-background">
              {customer.orders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-muted/40"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium tabular-nums">
                        {order.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className="block text-caption text-muted-foreground">
                        {formatDate(order.createdAt)} · {pluralize(order.units, 'item')}
                        {order.refunded > 0 ? ` · ${formatPrice(order.refunded)} refunded` : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <OrderStatus status={order.status} />
                      <span className="text-body-sm tabular-nums">{formatPrice(order.total)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-labelledby="customer-details">
          <h2 id="customer-details" className="eyebrow mb-3 text-foreground">
            Details
          </h2>
          <dl className="space-y-3 border border-border bg-background p-4 text-body-sm">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-caption text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-caption text-muted-foreground">
            Customers manage their own details and password from their account.
          </p>
        </aside>
      </div>
    </>
  );
}
