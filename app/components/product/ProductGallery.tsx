'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';

import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { cn, PLACEHOLDER_IMAGE } from '@/app/lib/utils';

interface GalleryImage {
  id: string;
  url: string;
  /** Written in the studio; empty falls back to the product name. */
  alt?: string | null;
}

interface ProductGalleryProps {
  images: GalleryImage[];
  productName: string;
}

const viewAlt = (productName: string, index: number, alt?: string | null) =>
  alt || (index === 0 ? productName : `${productName}, view ${index + 1}`);

/**
 * Two presentations of the same set: a snap carousel on touch devices, and a
 * main plate with a thumbnail rail on desktop. Either opens a full-screen
 * viewer, where a click (or tap) zooms into the point chosen.
 */
export function ProductGallery({ images, productName }: ProductGalleryProps) {
  const [active, setActive] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const safeImages = images.length > 0 ? images : [{ id: 'placeholder', url: PLACEHOLDER_IMAGE }];

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    setActive(Math.min(safeImages.length - 1, Math.max(0, index)));
  };

  return (
    <div>
      {/* Touch: snap carousel */}
      <div className="md:hidden">
        <div
          ref={trackRef}
          onScroll={handleScroll}
          className="hide-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
          aria-label={`${productName} images`}
        >
          {safeImages.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => {
                setActive(index);
                setViewerOpen(true);
              }}
              aria-label={`Enlarge view ${index + 1} of ${productName}`}
              className="media-frame aspect-product w-full shrink-0 snap-center"
            >
              <Image
                src={image.url}
                alt={viewAlt(productName, index, image.alt)}
                fill
                priority={index === 0}
                sizes="100vw"
                className="object-cover object-center"
              />
            </button>
          ))}
        </div>

        {safeImages.length > 1 ? (
          <div className="mt-4 flex items-center justify-center gap-2" aria-hidden="true">
            {safeImages.map((image, index) => (
              <span
                key={image.id}
                className={cn(
                  'h-px w-6 transition-colors duration-base',
                  index === active ? 'bg-foreground' : 'bg-border'
                )}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Pointer: plate + rail */}
      <div className="hidden md:block">
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          aria-label={`Enlarge view ${active + 1} of ${productName}`}
          className="group media-frame aspect-product block w-full cursor-zoom-in"
        >
          <Image
            key={safeImages[active]?.id}
            src={safeImages[active]?.url ?? PLACEHOLDER_IMAGE}
            alt={viewAlt(productName, active, safeImages[active]?.alt)}
            fill
            priority
            sizes="(min-width: 1024px) 52vw, 100vw"
            className="animate-fade object-cover object-center"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-4 right-4 inline-flex h-11 w-11 items-center justify-center bg-background/90 text-foreground opacity-0 transition-opacity duration-base group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <Maximize2 className="h-4 w-4" />
          </span>
        </button>

        {safeImages.length > 1 ? (
          <div className="mt-4 grid grid-cols-5 gap-4">
            {safeImages.map((image, index) => (
              <button
                key={image.id}
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show view ${index + 1} of ${productName}`}
                aria-current={index === active}
                className={cn(
                  'media-frame aspect-product w-full border transition-colors duration-fast',
                  index === active ? 'border-foreground' : 'border-transparent hover:border-border'
                )}
              >
                <Image
                  src={image.url}
                  alt=""
                  fill
                  sizes="12vw"
                  className="object-cover object-center"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <GalleryViewer
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        images={safeImages}
        index={active}
        onIndex={setActive}
        productName={productName}
      />
    </div>
  );
}

/** Full-screen viewer: arrows or the keyboard move between views; a click zooms in and out. */
function GalleryViewer({
  open,
  onClose,
  images,
  index,
  onIndex,
  productName,
}: {
  open: boolean;
  onClose: () => void;
  images: GalleryImage[];
  index: number;
  onIndex: (index: number) => void;
  productName: string;
}) {
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const count = images.length;
  const go = (step: number) => {
    setZoom(null);
    onIndex((index + step + count) % count);
  };

  // Arrow keys page through the views while the viewer is open.
  useEffect(() => {
    if (!open || count < 2) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!open) setZoom(null);
  }, [open]);

  const image = images[index] ?? images[0];

  return (
    <Overlay open={open} onClose={onClose} side="full" label={`${productName} images`}>
      <OverlayHeader
        title={count > 1 ? `View ${index + 1} of ${count}` : productName}
        onClose={onClose}
      />
      <div className="relative min-h-0 flex-1 overflow-hidden bg-background">
        <button
          type="button"
          data-autofocus
          aria-label={zoom ? 'Zoom out' : 'Zoom in'}
          onClick={(event) => {
            if (zoom) return setZoom(null);
            const box = event.currentTarget.getBoundingClientRect();
            // A keyboard click has no pointer position: zoom into the centre.
            const x = event.clientX ? ((event.clientX - box.left) / box.width) * 100 : 50;
            const y = event.clientY ? ((event.clientY - box.top) / box.height) * 100 : 50;
            setZoom({ x, y });
          }}
          className={cn('absolute inset-0', zoom ? 'cursor-zoom-out' : 'cursor-zoom-in')}
        >
          <Image
            key={image.id}
            src={image.url}
            alt={viewAlt(productName, index, image.alt)}
            fill
            sizes="100vw"
            className="object-contain transition-transform duration-base ease-editorial motion-reduce:transition-none"
            style={
              zoom
                ? { transform: 'scale(2.2)', transformOrigin: `${zoom.x}% ${zoom.y}%` }
                : undefined
            }
          />
        </button>

        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous view"
              className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-background/90 text-foreground hover:bg-background"
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next view"
              className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-background/90 text-foreground hover:bg-background"
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </div>
    </Overlay>
  );
}
