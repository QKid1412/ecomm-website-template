import Link from 'next/link';

import { ColumnHeader, Pagination } from '@/app/components/studio/ListControls';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { Button } from '@/app/components/ui/button';
import {
  CUSTOMER_SORTS,
  listStudioCustomers,
  type CustomerListQuery,
  type CustomerSort,
} from '@/app/db/queries/studio-customers';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';
import {
  listHref,
  pageParam,
  searchParam,
  searchText,
  type Search,
} from '@/app/lib/studio/list-query';
import { cn } from '@/app/lib/utils';

export const metadata = { title: 'Customers' };

const PAGE_SIZE = 25;

const SORT_LABELS: Record<CustomerSort, string> = {
  recent: 'Recent orders',
  spent: 'Most spent',
  orders: 'Most orders',
  joined: 'Newest accounts',
};

function parseQuery(search: Search): CustomerListQuery {
  const sort = searchParam(search, 'sort');
  return {
    q: searchText(search),
    sort: (CUSTOMER_SORTS as readonly string[]).includes(sort) ? (sort as CustomerSort) : 'recent',
    page: pageParam(search),
    pageSize: PAGE_SIZE,
  };
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage('/admin/customers');
  const query = parseQuery(await searchParams);
  const { items, total } = await listStudioCustomers(query);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (changes: Record<string, string | number | undefined>) =>
    listHref('/admin/customers', {
      q: query.q,
      sort: query.sort === 'recent' ? undefined : query.sort,
      page: query.page,
      ...changes,
    });

  return (
    <>
      <StudioHeader
        title="Customers"
        description={`Everyone with an account, with what they have ordered. ${pluralize(total, 'customer')} ${query.q ? 'match' : 'in all'}.`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Customers' }]}
      />

      <nav aria-label="Sort customers" className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        {CUSTOMER_SORTS.map((sort) => (
          <Link
            key={sort}
            href={href({ sort: sort === 'recent' ? undefined : sort, page: 1 })}
            aria-current={query.sort === sort ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center text-nav font-medium uppercase transition-colors duration-base',
              query.sort === sort
                ? 'text-foreground underline underline-offset-8'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {SORT_LABELS[sort]}
          </Link>
        ))}
      </nav>

      <form
        method="get"
        action="/admin/customers"
        role="search"
        className="mb-4 flex flex-wrap gap-3 border border-border bg-background p-3"
      >
        <label className="sr-only" htmlFor="q">
          Search customers
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder="Name or email"
          className="h-10 min-w-0 flex-1 border border-input bg-background px-3 text-body-sm"
        />
        {query.sort !== 'recent' ? <input type="hidden" name="sort" value={query.sort} /> : null}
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
            {query.q ? 'No customers match' : 'No customers yet'}
          </p>
          <p className="mt-2 text-body-sm text-muted-foreground">
            {query.q
              ? 'Try part of their email address.'
              : 'Customers appear here when they create an account.'}
          </p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border border border-border bg-background sm:hidden">
            {items.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/admin/customers/${customer.id}`}
                  className="flex items-start justify-between gap-3 px-3 py-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body-sm font-medium">
                      {customer.name || customer.email}
                    </span>
                    <span className="block truncate text-caption text-muted-foreground">
                      {customer.name ? customer.email : `Joined ${formatDate(customer.joinedAt)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-caption tabular-nums text-muted-foreground">
                    <span className="block text-body-sm text-foreground">
                      {formatPrice(customer.spent)}
                    </span>
                    {pluralize(customer.orders, 'order')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto border border-border bg-background sm:block">
            <table className="w-full min-w-[44rem] border-collapse text-body-sm">
              <thead className="border-b border-border bg-surface-muted/50">
                <tr>
                  <ColumnHeader>Customer</ColumnHeader>
                  <ColumnHeader>Joined</ColumnHeader>
                  <ColumnHeader>Last order</ColumnHeader>
                  <ColumnHeader align="text-right">Orders</ColumnHeader>
                  <ColumnHeader align="text-right">Spent</ColumnHeader>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((customer) => (
                  <tr key={customer.id} className="align-top hover:bg-surface-muted/40">
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/customers/${customer.id}`}
                        className="font-medium link-underline"
                      >
                        {customer.name || customer.email}
                      </Link>
                      <span className="block text-caption text-muted-foreground">
                        {[
                          customer.name ? customer.email : null,
                          customer.admin ? 'Studio access' : null,
                          customer.verified ? null : 'Email not confirmed',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{formatDate(customer.joinedAt)}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {customer.lastOrderAt ? formatDate(customer.lastOrderAt) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{customer.orders}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {formatPrice(customer.spent)}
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
