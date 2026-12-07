'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';

import { cn, PLACEHOLDER_IMAGE } from '@/app/lib/utils';

interface GalleryImage {
  id: string;
  url: string;
}

interface ProductGalleryProps {
  images: GalleryImage[];
  productName: string;
}

/**
 * Two presentations of the same set: a snap carousel on touch devices, and a
 * main plate with a thumbnail rail on desktop. No zoom lightbox — the images
 * are already shown as large as the column allows.
 */
export function ProductGallery({ images, productName }: ProductGalleryProps) {
  const [active, setActive] = useState(0);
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
            <div key={image.id} className="media-frame aspect-product w-full shrink-0 snap-center">
              <Image
                src={image.url}
                alt={index === 0 ? productName : `${productName}, view ${index + 1}`}
                fill
                priority={index === 0}
                sizes="100vw"
                className="object-cover object-center"
              />
            </div>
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
        <div className="media-frame aspect-product w-full">
          <Image
            key={safeImages[active]?.id}
            src={safeImages[active]?.url ?? PLACEHOLDER_IMAGE}
            alt={productName}
            fill
            priority
            sizes="(min-width: 1024px) 52vw, 100vw"
            className="animate-fade object-cover object-center"
          />
        </div>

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
    </div>
  );
}
