import Image from 'next/image';
import Link from 'next/link';

import {
  ColumnHeader,
  Pagination,
  SortHeader,
  StudioFigure,
} from '@/app/components/studio/ListControls';
import { ProductStatusBadge, StudioHeader } from '@/app/components/studio/StudioHeader';
import { StockAdjuster } from '@/app/components/studio/StockAdjuster';
import { Button } from '@/app/components/ui/button';
import {
  getInventorySummary,
  getStockMovements,
  INVENTORY_SORTS,
  listInventory,
  SALES_WINDOW_DAYS,
  type InventoryQuery,
} from '@/app/db/queries/studio-fulfilment';
import { requireAdminPage } from '@/app/lib/auth/server';
import { formatDateTime, formatPrice, pluralize } from '@/app/lib/format';
import {
  directionParam,
  listHref,
  pageParam,
  searchParam,
  searchText,
  type Search,
} from '@/app/lib/studio/list-query';

export const metadata = { title: 'Inventory' };

const PAGE_SIZE = 50;

/** Query string → a validated query; anything unexpected falls back to the default. */
function parseQuery(search: Search): InventoryQuery {
  const one = (key: string) => searchParam(search, key);
  const sort = INVENTORY_SORTS.includes(one('sort') as InventoryQuery['sort'])
    ? (one('sort') as InventoryQuery['sort'])
    : 'stock';
  const stock = one('stock');
  return {
    q: searchText(search),
    show: one('show') === 'all' ? 'all' : 'sale',
    stock: stock === 'low' || stock === 'out' || stock === 'in' ? stock : undefined,
    sort,
    dir: directionParam(search, sort === 'stock' || sort === 'name' ? 'asc' : 'desc'),
    page: pageParam(search),
    pageSize: PAGE_SIZE,
  };
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage('/admin/inventory');
  const query = parseQuery(await searchParams);
  const [{ items, total, lowStock }, summary, movements] = await Promise.all([
    listInventory(query),
    getInventorySummary(),
    getStockMovements(12),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  /** This page's URL with some parameters changed. */
  const href = (changes: Record<string, string | number | undefined>) =>
    listHref('/admin/inventory', {
      q: query.q,
      show: query.show === 'all' ? 'all' : undefined,
      stock: query.stock,
      sort: query.sort,
      dir: query.dir,
      page: query.page,
      ...changes,
    });
  const sortLink = (sort: InventoryQuery['sort'], label: string, align?: string) => (
    <SortHeader
      label={label}
      align={align}
      active={query.sort === sort}
      dir={query.dir}
      href={(dir) => href({ sort, dir, page: 1 })}
    />
  );

  return (
    <>
      <StudioHeader
        title="Inventory"
        description={`Stock for every variant, lowest first, with what sold in the last ${SALES_WINDOW_DAYS} days. Every adjustment needs a reason and is logged.`}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Inventory' }]}
      />

      <section aria-label="Stock on sale" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StudioFigure
          label="Units on sale"
          value={summary.units}
          hint={`${pluralize(summary.variants, 'variant')} customers can buy · ${formatPrice(summary.value)} at retail`}
        />
        <StudioFigure
          label="Low stock"
          value={summary.low}
          hint={
            lowStock > 0 ? `Variants on sale with 1–${lowStock} left` : 'Low-stock warning is off'
          }
        />
        <StudioFigure
          label="Out of stock"
          value={summary.out}
          hint="Variants on sale with none left"
        />
        <StudioFigure
          label="To pack"
          value={summary.toPack.units}
          hint={`Units in ${pluralize(summary.toPack.orders, 'order')} awaiting fulfilment (already taken from stock)`}
        />
      </section>

      <form
        method="get"
        action="/admin/inventory"
        role="search"
        className="mb-4 grid gap-3 border border-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <label className="sr-only" htmlFor="q">
          Search by name or SKU
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder="Search name or SKU"
          className="h-10 border border-input bg-background px-3 text-body-sm"
        />
        <label className="sr-only" htmlFor="show">
          Which variants
        </label>
        <select
          id="show"
          name="show"
          defaultValue={query.show}
          className="h-10 border border-input bg-background px-2 text-body-sm"
        >
          <option value="sale">On sale</option>
          <option value="all">All, incl. drafts and retired</option>
        </select>
        <label className="sr-only" htmlFor="stock">
          Stock level
        </label>
        <select
          id="stock"
          name="stock"
          defaultValue={query.stock ?? ''}
          className="h-10 border border-input bg-background px-2 text-body-sm"
        >
          <option value="">Any stock</option>
          <option value="out">Out of stock</option>
          <option value="low">Low (1–{lowStock})</option>
          <option value="in">In stock (over {lowStock})</option>
        </select>
        <input type="hidden" name="sort" value={query.sort} />
        <input type="hidden" name="dir" value={query.dir} />
        <div className="flex gap-2">
          <Button type="submit" variant="outline" className="h-10">
            Filter
          </Button>
          <Link href="/admin/inventory" className="self-center text-caption link-underline">
            Reset
          </Link>
        </div>
      </form>

      <p className="mb-2 text-caption text-muted-foreground">{pluralize(total, 'variant')}</p>

      {items.length === 0 ? (
        <div className="border border-border bg-background px-6 py-16 text-center">
          <p className="font-serif text-h4">No variants match</p>
          <p className="mt-2 text-body-sm text-muted-foreground">Change the filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-border bg-background">
          <table className="w-full min-w-[52rem] border-collapse text-body-sm">
            <thead className="border-b border-border bg-surface-muted/50">
              <tr>
                <th scope="col" className="w-14 px-3 py-2.5">
                  <span className="sr-only">Image</span>
                </th>
                {sortLink('name', 'Product')}
                <ColumnHeader>Status</ColumnHeader>
                <ColumnHeader align="text-right">Price</ColumnHeader>
                {sortLink('sold', `Sold (${SALES_WINDOW_DAYS}d)`, 'text-right')}
                {sortLink('stock', 'Stock')}
                {sortLink('updated', 'Changed', 'text-right')}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => {
                const label = item.variant ? `${item.name} (${item.variant})` : item.name;
                return (
                  <tr key={item.id} className="align-top hover:bg-surface-muted/40">
                    <td className="px-3 py-2">
                      <span className="media-frame relative block aspect-square w-10">
                        <Image src={item.image} alt="" fill sizes="40px" className="object-cover" />
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/products/${item.productId}`}
                        className="font-medium link-underline"
                      >
                        {item.name}
                      </Link>
                      <p className="text-caption text-muted-foreground">
                        {[item.variant, item.sku].filter(Boolean).join(' · ') || 'One variant'}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <ProductStatusBadge status={item.status} />
                      {!item.isActive ? (
                        <span className="mt-1 block text-caption text-muted-foreground">
                          Variant retired
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPrice(item.price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.sold}</td>
                    <td className="px-3 py-1">
                      <StockAdjuster variantId={item.id} stock={item.stock} label={label} />
                      {item.onSale && item.stock === 0 ? (
                        <span className="block text-caption text-destructive">Sold out</span>
                      ) : item.onSale && item.stock <= lowStock ? (
                        <span className="block text-caption text-gold">Low</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right text-caption text-muted-foreground">
                      {formatDateTime(item.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={query.page} pages={pages} href={(page) => href({ page })} />

      <section
        aria-labelledby="movements-heading"
        className="mt-8 border border-border bg-background p-4"
      >
        <h2 id="movements-heading" className="eyebrow mb-3">
          Recent stock changes
        </h2>
        {movements.length === 0 ? (
          <p className="py-6 text-body-sm text-muted-foreground">No stock changes recorded yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {movements.map((movement) => (
              <li key={movement.id} className="py-3 text-body-sm">
                <p>
                  <span className="font-medium">{movement.actor || 'An administrator'}</span>{' '}
                  {movement.added ? 'added stock to' : 'removed stock from'}{' '}
                  {movement.productId ? (
                    <Link href={`/admin/products/${movement.productId}`} className="link-underline">
                      {movement.name}
                    </Link>
                  ) : (
                    movement.name
                  )}
                  {movement.variant ? ` (${movement.variant})` : ''}
                </p>
                <p className="mt-0.5 text-caption text-muted-foreground">
                  {formatDateTime(movement.createdAt)}
                  {movement.from !== null ? ` · ${movement.from} → ${movement.to}` : ''}
                  {movement.reason ? ` · ${movement.reason}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
