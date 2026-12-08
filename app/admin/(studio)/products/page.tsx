import Image from 'next/image';
import Link from 'next/link';

import { ColumnHeader, Pagination, SortHeader } from '@/app/components/studio/ListControls';
import { ProductCsv } from '@/app/components/studio/ProductCsv';
import { ProductStatusBadge, StudioHeader } from '@/app/components/studio/StudioHeader';
import { Button } from '@/app/components/ui/button';
import {
  getStudioCategories,
  listStudioProducts,
  PRODUCT_SORTS,
  type ProductListQuery,
} from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';
import { PRODUCT_STATUSES } from '@/app/lib/constants';
import { formatDate, formatPrice, pluralize } from '@/app/lib/format';
import {
  directionParam,
  listHref,
  pageParam,
  searchParam,
  searchText,
  type Search,
} from '@/app/lib/studio/list-query';
import type { ProductStatus } from '@/app/lib/types';
import { isUuid } from '@/app/lib/validation';

export const metadata = { title: 'Products' };

const PAGE_SIZE = 25;

/** Query string → a validated query; anything unexpected falls back to the default. */
function parseQuery(search: Search): ProductListQuery {
  const one = (key: string) => searchParam(search, key);
  const sort = PRODUCT_SORTS.includes(one('sort') as ProductListQuery['sort'])
    ? (one('sort') as ProductListQuery['sort'])
    : 'updated';
  const stock = one('stock');
  return {
    q: searchText(search),
    categoryId: isUuid(one('category')) ? one('category') : undefined,
    status: PRODUCT_STATUSES.includes(one('status') as ProductStatus)
      ? (one('status') as ProductStatus)
      : undefined,
    stock: stock === 'low' || stock === 'out' ? stock : undefined,
    sort,
    dir: directionParam(search, sort === 'name' ? 'asc' : 'desc'),
    page: pageParam(search),
    pageSize: PAGE_SIZE,
  };
}

function priceRange(min: number | null, max: number | null) {
  if (min === null) return '—';
  return min === max ? formatPrice(min) : `${formatPrice(min)}–${formatPrice(max ?? min)}`;
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage('/admin/products');
  const query = parseQuery(await searchParams);
  const [{ items, total }, categories] = await Promise.all([
    listStudioProducts(query),
    getStudioCategories(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  /** This page's URL with some parameters changed. */
  const href = (changes: Record<string, string | number | undefined>) =>
    listHref('/admin/products', {
      q: query.q,
      category: query.categoryId,
      status: query.status,
      stock: query.stock,
      sort: query.sort,
      dir: query.dir,
      page: query.page,
      ...changes,
    });
  const sortLink = (sort: ProductListQuery['sort'], label: string, align?: string) => (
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
        title="Products"
        description={pluralize(total, 'product')}
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Products' }]}
        actions={
          <>
            <ProductCsv />
            <Button asChild>
              <Link href="/admin/products/new">New product</Link>
            </Button>
          </>
        }
      />

      <form
        method="get"
        action="/admin/products"
        role="search"
        className="mb-4 grid gap-3 border border-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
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
        <label className="sr-only" htmlFor="category">
          Collection
        </label>
        <select
          id="category"
          name="category"
          defaultValue={query.categoryId ?? ''}
          className="h-10 border border-input bg-background px-2 text-body-sm"
        >
          <option value="">All collections</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          defaultValue={query.status ?? ''}
          className="h-10 border border-input bg-background px-2 text-body-sm"
        >
          <option value="">Any status</option>
          {PRODUCT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status[0].toUpperCase() + status.slice(1)}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="stock">
          Availability
        </label>
        <select
          id="stock"
          name="stock"
          defaultValue={query.stock ?? ''}
          className="h-10 border border-input bg-background px-2 text-body-sm"
        >
          <option value="">Any stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
        <input type="hidden" name="sort" value={query.sort} />
        <input type="hidden" name="dir" value={query.dir} />
        <div className="flex gap-2">
          <Button type="submit" variant="outline" className="h-10">
            Filter
          </Button>
          <Link href="/admin/products" className="self-center text-caption link-underline">
            Reset
          </Link>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="border border-border bg-background px-6 py-16 text-center">
          <p className="font-serif text-h4">No products match</p>
          <p className="mt-2 text-body-sm text-muted-foreground">
            Change the filters, or add a new product.
          </p>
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
                <ColumnHeader>Collection</ColumnHeader>
                {sortLink('price', 'Price', 'text-right')}
                {sortLink('stock', 'Stock', 'text-right')}
                <ColumnHeader>Status</ColumnHeader>
                {sortLink('updated', 'Updated', 'text-right')}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-surface-muted/40">
                  <td className="px-3 py-2">
                    <span className="media-frame relative block aspect-square w-10">
                      <Image src={item.image} alt="" fill sizes="40px" className="object-cover" />
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/admin/products/${item.id}`}
                      className="font-medium link-underline"
                    >
                      {item.name}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      /{item.slug}
                      {item.skus ? ` · ${item.skus}` : ''}
                      {item.variantCount > 1 ? ` · ${item.variantCount} variants` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{item.category ?? '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {priceRange(item.minPrice, item.maxPrice)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {item.stock}
                    {item.outCount > 0 ? (
                      <span className="block text-caption text-destructive">
                        {item.outCount} out
                      </span>
                    ) : item.lowCount > 0 ? (
                      <span className="block text-caption text-gold">{item.lowCount} low</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <ProductStatusBadge status={item.status} />
                    {item.hasImage ? null : (
                      <span className="block text-caption text-gold">No photo</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right text-caption text-muted-foreground">
                    {formatDate(item.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={query.page} pages={pages} href={(page) => href({ page })} />
    </>
  );
}
