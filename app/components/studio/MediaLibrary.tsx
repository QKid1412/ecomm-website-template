'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { formatDate, pluralize } from '@/app/lib/format';
import { cn } from '@/app/lib/utils';

import { call, json } from './api';

interface MediaItem {
  url: string;
  uploadedAt: string;
  kind: 'products' | 'categories' | 'store';
  uses: { label: string; href: string }[];
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unused', label: 'Unused' },
  { id: 'products', label: 'Products' },
  { id: 'categories', label: 'Collections' },
  { id: 'store', label: 'Store' },
] as const;
type Filter = (typeof FILTERS)[number]['id'];

const PAGE = 60;

/** Every stored image, where it is used, and removal of the ones nothing uses. */
export function MediaLibrary({ items }: { items: MediaItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: items.length,
      unused: items.filter((item) => item.uses.length === 0).length,
      products: items.filter((item) => item.kind === 'products').length,
      categories: items.filter((item) => item.kind === 'categories').length,
      store: items.filter((item) => item.kind === 'store').length,
    }),
    [items]
  );
  const visible = items.filter((item) =>
    filter === 'all' ? true : filter === 'unused' ? item.uses.length === 0 : item.kind === filter
  );

  const remove = async (url: string) => {
    if (!window.confirm('Delete this image? It cannot be undone.')) return;
    setBusy(url);
    try {
      await call('/api/admin/media', json('DELETE', { url }));
      toast.success('Image deleted');
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const sweep = async () => {
    setBusy('sweep');
    try {
      const { removed } = (await call('/api/admin/images/sweep', {
        method: 'POST',
      })) as unknown as {
        removed: number;
      };
      toast.success(
        removed
          ? `Removed ${pluralize(removed, 'unused image')}`
          : 'No unused images over a day old'
      );
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter images" className="flex flex-wrap gap-x-6 gap-y-2">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                setShown(PAGE);
              }}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 text-nav font-medium uppercase transition-colors duration-base',
                filter === id
                  ? 'text-foreground underline underline-offset-8'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
              <span className="text-caption tabular-nums text-muted-foreground">{counts[id]}</span>
            </button>
          ))}
        </nav>
        <Button variant="outline" onClick={sweep} disabled={busy !== null || counts.unused === 0}>
          {busy === 'sweep' ? 'Removing…' : 'Remove unused images'}
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="border border-border bg-background px-6 py-16 text-center">
          <p className="font-serif text-h4">
            {filter === 'unused' ? 'Every image is in use' : 'No images here yet'}
          </p>
          <p className="mt-2 text-body-sm text-muted-foreground">
            Images are added in the product editor, on collections and in Settings.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visible.slice(0, shown).map((item) => (
            <li key={item.url} className="flex flex-col border border-border bg-background">
              <span className="relative block aspect-square bg-surface-muted">
                <Image
                  src={item.url}
                  alt=""
                  fill
                  sizes="(min-width: 1280px) 20vw, (min-width: 640px) 30vw, 50vw"
                  className="object-contain"
                />
              </span>
              <div className="flex flex-1 flex-col gap-1 p-2 text-caption">
                {item.uses.length ? (
                  <ul className="space-y-0.5">
                    {item.uses.slice(0, 3).map((use) => (
                      <li key={`${use.href}${use.label}`} className="truncate">
                        <Link href={use.href} className="link-underline">
                          {use.label}
                        </Link>
                      </li>
                    ))}
                    {item.uses.length > 3 ? (
                      <li className="text-muted-foreground">and {item.uses.length - 3} more</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">Not used</p>
                )}
                <p className="mt-auto text-muted-foreground tabular-nums">
                  {formatDate(item.uploadedAt)}
                </p>
                {item.uses.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => remove(item.url)}
                    disabled={busy !== null}
                    className="min-h-9 self-start text-destructive link-underline disabled:opacity-50"
                  >
                    {busy === item.url ? 'Deleting…' : 'Delete'}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {visible.length > shown ? (
        <div className="mt-6 text-center">
          <Button variant="outline" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      ) : null}
    </>
  );
}
