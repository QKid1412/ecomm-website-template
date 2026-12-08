'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';

import { Spinner } from '@/app/components/ui/spinner';

interface StoredImage {
  id: string;
  url: string;
  isPrimary: boolean;
  alt: string;
}

interface Pending {
  file: File;
  preview: string;
  width?: number;
  height?: number;
  replace?: string;
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
const MAX_BYTES = 4 * 1024 * 1024;

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

async function call(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong');
  return data;
}

/**
 * A product's gallery. Each action is saved straight away by the server, which keeps the main
 * image and the product's cover in step; the list then reloads from what was stored.
 */
export function ImageManager({ productId, images }: { productId: string; images: StoredImage[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/api/admin/products/${productId}/images`;

  // Free the preview's object URL when it is replaced or the component goes away.
  useEffect(() => () => (pending ? URL.revokeObjectURL(pending.preview) : undefined), [pending]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(done);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const choose = (replace?: string) => {
    if (input.current) {
      input.current.dataset.replace = replace ?? '';
      input.current.click();
    }
  };

  const onFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const replace = event.target.dataset.replace || undefined;
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES)
      return toast.error(`${file.name} is ${sizeLabel(file.size)}; at most 4 MB`);
    const preview = URL.createObjectURL(file);
    const probe = new window.Image();
    probe.onload = () =>
      setPending((current) =>
        current?.preview === preview
          ? { ...current, width: probe.naturalWidth, height: probe.naturalHeight }
          : current
      );
    probe.src = preview;
    setPending({ file, preview, replace });
  };

  const upload = () =>
    pending &&
    run(
      async () => {
        const form = new FormData();
        form.append('file', pending.file);
        if (pending.replace) form.append('replace', pending.replace);
        await call(base, { method: 'POST', body: form });
        setPending(null);
      },
      pending.replace ? 'Image replaced' : 'Image added'
    );

  const arrange = (order: string[], primary?: string) =>
    run(
      () =>
        call(base, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order, ...(primary ? { primary } : {}) }),
        }),
      primary ? 'Main image set' : 'Order saved'
    );

  const move = (index: number, by: -1 | 1) => {
    const order = images.map((image) => image.id);
    [order[index], order[index + by]] = [order[index + by], order[index]];
    arrange(order);
  };

  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFile}
      />

      {images.length === 0 ? (
        <p className="text-caption text-muted-foreground">
          No images yet; the shop shows a neutral placeholder.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {images.map((image, index) => (
            <li key={image.id} className="border border-border">
              <span className="media-frame relative block aspect-square">
                <Image src={image.url} alt="" fill sizes="160px" className="object-cover" />
                {image.isPrimary ? (
                  <span className="absolute left-1 top-1 bg-foreground px-1.5 text-label text-background">
                    Main
                  </span>
                ) : null}
              </span>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 p-2 text-caption">
                <button
                  type="button"
                  disabled={busy || index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`Move image ${index + 1} earlier`}
                  className="disabled:opacity-30"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy || index === images.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`Move image ${index + 1} later`}
                  className="disabled:opacity-30"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {!image.isPrimary ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      arrange(
                        images.map((i) => i.id),
                        image.id
                      )
                    }
                    className="link-underline"
                  >
                    Make main
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => choose(image.id)}
                  className="link-underline"
                >
                  Replace
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    window.confirm('Remove this image from the product?') &&
                    run(() => call(`${base}/${image.id}`, { method: 'DELETE' }), 'Image removed')
                  }
                  className="link-underline text-destructive"
                >
                  Remove
                </button>
              </div>
              <label className="block px-2 pb-2">
                <span className="sr-only">Description of image {index + 1}</span>
                <input
                  type="text"
                  defaultValue={image.alt}
                  maxLength={200}
                  placeholder="Describe the image"
                  disabled={busy}
                  onBlur={(event) => {
                    const alt = event.target.value.trim();
                    if (alt === image.alt) return;
                    run(
                      () =>
                        call(`${base}/${image.id}`, {
                          method: 'PATCH',
                          headers: { 'content-type': 'application/json' },
                          body: JSON.stringify({ alt }),
                        }),
                      'Description saved'
                    );
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-caption"
                />
              </label>
            </li>
          ))}
        </ul>
      )}

      {pending ? (
        <div className="space-y-2 border border-gold/50 p-2">
          <span className="media-frame relative block aspect-square w-32">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local, not-yet-uploaded preview */}
            <img src={pending.preview} alt="" className="h-full w-full object-cover" />
          </span>
          <p className="text-caption text-muted-foreground">
            {pending.file.name} · {sizeLabel(pending.file.size)}
            {pending.width ? ` · ${pending.width} × ${pending.height}px` : ''}
            {pending.replace ? ' · replaces the selected image' : ''}
          </p>
          <p className="text-caption text-muted-foreground">
            Saved as WebP, at most 2400px on its longest side, without camera or location data.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={upload}
              disabled={busy}
              className="h-9 bg-foreground px-3 text-caption text-background disabled:opacity-50"
            >
              {busy ? <Spinner size="sm" tone="inverse" label="Uploading" /> : 'Upload'}
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="text-caption link-underline"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => choose()}
          className="text-caption link-underline"
        >
          Add an image
        </button>
      )}
      <p className="text-caption text-muted-foreground">
        JPEG, PNG, WebP or AVIF; 200–6000px; at most 4 MB.
      </p>
    </div>
  );
}
