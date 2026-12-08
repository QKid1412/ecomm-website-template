'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';

import { formatPrice } from '@/app/lib/format';
import type { Product } from '@/app/lib/types';
import { useUIStore } from '@/app/lib/ui-store';
import { cn, getProductImage } from '@/app/lib/utils';
import { Overlay } from '@/app/components/ui/overlay';
import { Skeleton } from '@/app/components/ui/states';

interface SearchProduct {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  image: string;
  category: string | null;
}

const RECENT_KEY = 'store-recent-searches';
const MAX_RECENT = 5;

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

/**
 * Search is a full-bleed sheet dropped from the top of the page rather than a
 * cramped popover: results are shown as product previews, so search feels like
 * browsing rather than querying a database.
 */
export function SearchOverlay() {
  const { searchOpen, closeSearch } = useUIStore();
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<SearchProduct[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (!searchOpen) return;
    setRecent(readRecent());
  }, [searchOpen]);

  // Fetched once per session from the server, which reads Neon. The browser
  // never queries the database directly.
  useEffect(() => {
    if (!searchOpen || products !== null) return;

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch('/api/catalogue', { signal: controller.signal });
        if (!response.ok) throw new Error('Catalogue unavailable');

        const data = (await response.json()) as { products?: Product[] };
        setProducts(
          (data.products ?? []).map((product) => ({
            id: product.id,
            slug: product.slug,
            name: product.name,
            description: product.description ?? null,
            price: product.price,
            category: product.categories?.name ?? null,
            image: getProductImage(product),
          }))
        );
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        setLoadFailed(true);
        setProducts([]);
      }
    })();

    return () => controller.abort();
  }, [searchOpen, products]);

  const trimmed = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!products || trimmed.length < 2) return [];
    return products
      .filter((product) =>
        [product.name, product.category, product.description]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(trimmed))
      )
      .slice(0, 8);
  }, [products, trimmed]);

  const rememberQuery = (value: string) => {
    const term = value.trim();
    if (term.length < 2) return;
    const next = [term, ...recent.filter((item) => item !== term)].slice(0, MAX_RECENT);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* Recent searches are a nicety; storage may be unavailable. */
    }
  };

  const handleClose = () => {
    closeSearch();
    setQuery('');
  };

  return (
    <Overlay
      open={searchOpen}
      onClose={handleClose}
      side="top"
      label="Search products"
      className="max-h-[92vh]"
    >
      <div className="container-editorial">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            rememberQuery(query);
          }}
          className="flex items-center gap-4 border-b border-border py-6"
        >
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            data-autofocus
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products and collections"
            aria-label="Search products"
            className="h-12 w-full border-0 bg-transparent p-0 font-serif text-[1.375rem] text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0 sm:text-[1.75rem]"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close search"
            className="-mr-2 inline-flex h-10 w-10 shrink-0 items-center justify-center text-foreground transition-opacity duration-fast hover:opacity-60"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="container-editorial py-8">
          {trimmed.length < 2 ? (
            <div className="space-y-8">
              {recent.length > 0 ? (
                <div>
                  <p className="eyebrow mb-4">Recent searches</p>
                  <ul className="flex flex-wrap gap-2">
                    {recent.map((term) => (
                      <li key={term}>
                        <button
                          type="button"
                          onClick={() => setQuery(term)}
                          className="border border-border px-3 py-2 text-caption text-muted-foreground transition-colors duration-fast hover:border-foreground hover:text-foreground"
                        >
                          {term}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div>
                <p className="eyebrow mb-4">Browse</p>
                <ul className="space-y-2">
                  {[
                    { label: 'All products', href: '/shop' },
                    { label: 'Collections', href: '/collections' },
                  ].map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        onClick={handleClose}
                        className="link-underline font-serif text-h4"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : products === null ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex gap-4">
                  <Skeleton className="aspect-product w-20" />
                  <div className="flex-1 space-y-2 py-2">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="max-w-prose py-8">
              <p className="eyebrow mb-3">No matches</p>
              <h2 className="text-h3">
                {loadFailed
                  ? 'Search is unavailable right now'
                  : `Nothing found for “${query.trim()}”`}
              </h2>
              <p className="mt-3 text-body text-muted-foreground">
                {loadFailed
                  ? 'Please try again in a moment, or browse the full shop.'
                  : 'Try another word, a collection name, or browse everything in the shop.'}
              </p>
              <Link
                href="/shop"
                onClick={handleClose}
                className="link-underline mt-6 inline-block text-nav font-medium uppercase"
              >
                View all products
              </Link>
            </div>
          ) : (
            <>
              <p className="eyebrow mb-5">
                {results.length} {results.length === 1 ? 'result' : 'results'}
              </p>
              <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {results.map((product) => (
                  <li key={product.id}>
                    <Link
                      href={`/products/${product.slug}`}
                      onClick={() => {
                        rememberQuery(query);
                        handleClose();
                      }}
                      className={cn(
                        'group flex items-center gap-4 border border-transparent p-2 transition-colors duration-fast',
                        'hover:border-border hover:bg-surface'
                      )}
                    >
                      <span className="media-frame aspect-product w-16 shrink-0">
                        <Image
                          src={product.image}
                          alt=""
                          fill
                          sizes="64px"
                          className="object-cover object-center"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        {product.category ? (
                          <span className="eyebrow block">{product.category}</span>
                        ) : null}
                        <span className="mt-1 block truncate font-serif text-[1.0625rem]">
                          {product.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-price tabular-nums text-muted-foreground">
                        {formatPrice(product.price)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href={`/shop?q=${encodeURIComponent(query.trim())}`}
                onClick={() => {
                  rememberQuery(query);
                  handleClose();
                }}
                className="link-underline mt-6 inline-block text-nav font-medium uppercase"
              >
                See all results
              </Link>
            </>
          )}
        </div>
      </div>
    </Overlay>
  );
}
