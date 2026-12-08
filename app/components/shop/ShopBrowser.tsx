'use client';

import { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

import { pluralize } from '@/app/lib/format';
import type { Category, Product } from '@/app/lib/types';
import { cn } from '@/app/lib/utils';
import { ProductGrid } from '@/app/components/product/ProductGrid';
import { EmptyState } from '@/app/components/ui/states';
import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { Button } from '@/app/components/ui/button';

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'name';

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'featured', label: 'Featured' },
  { key: 'price-asc', label: 'Price, low to high' },
  { key: 'price-desc', label: 'Price, high to low' },
  { key: 'name', label: 'Alphabetical' },
];

interface ShopBrowserProps {
  products: Product[];
  categories: Category[];
  /** Locks the collection filter, e.g. on a single-collection page. */
  lockedCategoryId?: string;
}

/**
 * Discovery controls stay visually quiet on desktop (a hairline row above the
 * grid) and move into a bottom sheet on mobile, so filters never take the
 * screen away from the product photography.
 */
export function ShopBrowser({ products, categories, lockedCategoryId }: ShopBrowserProps) {
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('featured');
  const [sheetOpen, setSheetOpen] = useState(false);

  const showCategoryFilter = !lockedCategoryId && categories.length > 1;

  const visible = useMemo(() => {
    let next = products;

    if (categoryIds.length > 0) {
      next = next.filter((product) => categoryIds.includes(product.category_id ?? ''));
    }

    if (inStockOnly) {
      next = next.filter((product) => (product.stock ?? 0) > 0);
    }

    const sorted = [...next];
    switch (sort) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      default:
        sorted.sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)));
    }
    return sorted;
  }, [products, categoryIds, inStockOnly, sort]);

  const toggleCategory = (id: string) =>
    setCategoryIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );

  const activeFilterCount = categoryIds.length + (inStockOnly ? 1 : 0);
  const clearAll = () => {
    setCategoryIds([]);
    setInStockOnly(false);
  };

  const filterControls = (
    <div className="space-y-8">
      {showCategoryFilter ? (
        <fieldset>
          <legend className="eyebrow mb-4">Collection</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => {
              const active = categoryIds.includes(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(category.id)}
                  className={cn(
                    'border px-4 py-2.5 text-caption transition-colors duration-fast',
                    active
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-muted-foreground hover:border-foreground hover:text-foreground'
                  )}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="eyebrow mb-4">Availability</legend>
        <label className="flex cursor-pointer items-center gap-3 text-body-sm text-foreground">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => setInStockOnly(event.target.checked)}
            className="h-4 w-4 rounded-md border-border text-foreground focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          />
          In stock only
        </label>
      </fieldset>

      <fieldset>
        <legend className="eyebrow mb-4">Sort by</legend>
        <div className="space-y-2">
          {SORTS.map((option) => (
            <label
              key={option.key}
              className="flex cursor-pointer items-center gap-3 text-body-sm text-foreground"
            >
              <input
                type="radio"
                name="shop-sort-sheet"
                checked={sort === option.key}
                onChange={() => setSort(option.key)}
                className="h-4 w-4 border-border text-foreground focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div>
      {/* Desktop control row */}
      <div className="hidden items-end justify-between gap-6 border-b border-border pb-4 md:flex">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="text-caption text-muted-foreground">
            {pluralize(visible.length, 'product')}
          </p>

          {showCategoryFilter ? (
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((category) => {
                const active = categoryIds.includes(category.id);
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleCategory(category.id)}
                    className={cn(
                      'text-caption transition-colors duration-fast',
                      active
                        ? 'text-foreground underline underline-offset-4'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {category.name}
                  </button>
                );
              })}
            </div>
          ) : null}

          <label className="flex cursor-pointer items-center gap-2 text-caption text-muted-foreground">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(event) => setInStockOnly(event.target.checked)}
              className="h-3.5 w-3.5 rounded-md border-border text-foreground focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
            In stock only
          </label>

          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden="true" className="h-3 w-3" />
              Clear
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="shop-sort" className="eyebrow">
            Sort
          </label>
          <select
            id="shop-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="border-0 border-b border-border bg-transparent py-1 pl-0 pr-7 text-caption text-foreground focus:border-foreground focus:outline-none focus:ring-0"
          >
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mobile control row */}
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4 md:hidden">
        <p className="text-caption text-muted-foreground">{pluralize(visible.length, 'product')}</p>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="inline-flex items-center gap-2 text-nav font-medium uppercase text-foreground"
        >
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
          Filter &amp; sort
          {activeFilterCount > 0 ? (
            <span className="inline-flex h-5 min-w-5 items-center justify-center bg-foreground px-1 text-[0.625rem] text-background">
              {activeFilterCount}
            </span>
          ) : null}
        </button>
      </div>

      {visible.length > 0 ? (
        <ProductGrid className="mt-10 sm:mt-14" products={visible} priorityCount={2} />
      ) : (
        <EmptyState
          eyebrow="No matches"
          title="Nothing fits those filters"
          description="Try widening your selection or clearing the filters."
          action={{ label: 'Clear filters', onClick: clearAll }}
        />
      )}

      <Overlay
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        side="bottom"
        label="Filter and sort"
      >
        <OverlayHeader title="Filter & sort" onClose={() => setSheetOpen(false)} />
        <div className="flex-1 overflow-y-auto overscroll-contain px-gutter py-8">
          {filterControls}
        </div>
        <div className="flex items-center gap-3 border-t border-border px-gutter py-5">
          <Button variant="outline" className="flex-1" onClick={clearAll}>
            Clear
          </Button>
          <Button className="flex-1" data-autofocus onClick={() => setSheetOpen(false)}>
            Show {visible.length}
          </Button>
        </div>
      </Overlay>
    </div>
  );
}
