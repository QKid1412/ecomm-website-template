'use client';

import { useState } from 'react';
import { Monitor, RotateCw, Smartphone } from 'lucide-react';

import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { Button } from '@/app/components/ui/button';
import { cn } from '@/app/lib/utils';
import { inputClass } from './fields';

const PAGES = [
  { path: '/', label: 'Home' },
  { path: '/shop', label: 'Shop' },
  { path: '/collections', label: 'Collections' },
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
];

/**
 * The real storefront, rendered with the unsaved settings (a draft only this administrator's
 * browser reads), at desktop or phone width. Closing it ends the preview for this browser.
 */
export function PreviewDialog({
  open,
  version,
  onClose,
}: {
  open: boolean;
  /** Changes whenever a new draft is stored, so the frame reloads. */
  version: number;
  onClose: () => void;
}) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [path, setPath] = useState('/');
  const [reload, setReload] = useState(0);

  const close = () => {
    // Leave draft mode, so other tabs show the published store again.
    fetch('/api/admin/preview?exit=1', { redirect: 'manual' }).catch(() => undefined);
    onClose();
  };

  return (
    <Overlay open={open} onClose={close} side="full" label="Preview of the store">
      <OverlayHeader title="Preview — not yet saved" onClose={close} />
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-gutter py-3">
        <div className="flex rounded-md border border-border p-0.5" role="group" aria-label="Width">
          {(
            [
              ['desktop', 'Desktop', Monitor],
              ['mobile', 'Phone', Smartphone],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={device === id}
              onClick={() => setDevice(id)}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-caption',
                device === id ? 'bg-foreground text-background' : 'text-muted-foreground'
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-caption">
          <span>Page</span>
          <select
            className={cn(inputClass, 'mt-0 h-9 w-auto')}
            value={path}
            onChange={(event) => setPath(event.target.value)}
          >
            {PAGES.map((page) => (
              <option key={page.path} value={page.path}>
                {page.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="ghost" size="sm" onClick={() => setReload((n) => n + 1)}>
          <RotateCw /> Reload
        </Button>
        <p className="text-caption text-muted-foreground">
          Visitors still see the published store until you save.
        </p>
      </div>
      <div className="flex flex-1 justify-center overflow-auto bg-surface-muted p-4">
        {open ? (
          <iframe
            key={`${version}-${reload}-${path}`}
            title="Store preview"
            src={`/api/admin/preview?path=${encodeURIComponent(path)}`}
            className={cn(
              'h-full min-h-[70vh] rounded-md border border-border bg-background shadow-overlay',
              device === 'mobile' ? 'w-[390px] shrink-0' : 'w-full'
            )}
          />
        ) : null}
      </div>
    </Overlay>
  );
}
