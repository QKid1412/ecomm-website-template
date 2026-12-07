import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import type { CollectionCover } from '@/app/db/queries/catalogue';
import { pluralize } from '@/app/lib/format';
import { cn } from '@/app/lib/utils';

/**
 * Collections are shown as compact plates with the label set beneath on ivory —
 * no gradient scrim, so the photography keeps its own colour.
 */
export function CollectionBlocks({
  collections,
  className,
}: {
  collections: CollectionCover[];
  className?: string;
}) {
  if (collections.length === 0) return null;

  return (
    <div
      className={cn(
        'grid gap-x-4 gap-y-12 sm:grid-cols-2 sm:gap-x-6',
        collections.length > 2 && 'lg:grid-cols-3',
        className
      )}
    >
      {collections.map((collection) => (
        <Link key={collection.id} href={`/collections/${collection.slug}`} className="group block">
          <div className="media-frame aspect-[4/3] w-full">
            <Image
              src={collection.cover}
              alt=""
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover object-center transition-transform duration-slow ease-editorial group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
            />
          </div>

          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-serif text-h3">
                <span className="link-underline">{collection.name}</span>
              </h3>
              {collection.description ? (
                <p className="mt-2 max-w-[38ch] text-body text-muted-foreground">
                  {collection.description}
                </p>
              ) : null}
              {collection.productCount > 0 ? (
                <p className="mt-3 text-caption text-muted-foreground">
                  {pluralize(collection.productCount, 'product')}
                </p>
              ) : null}
            </div>

            <ArrowRight
              aria-hidden="true"
              className="mt-2 h-4 w-4 shrink-0 transition-transform duration-base ease-editorial group-hover:translate-x-1"
            />
          </div>
        </Link>
      ))}
    </div>
  );
}
