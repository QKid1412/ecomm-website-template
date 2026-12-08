import Image from 'next/image';

import { SmartLink } from '@/app/components/ui/smart-link';
import type { StoreSettings } from '@/app/lib/settings';
import { cn } from '@/app/lib/utils';

/** A photograph beside a short text, e.g. the story behind the products. */
export function ImageText({ block }: { block: StoreSettings['home']['imageText'] }) {
  if (!block.title && !block.text && !block.image) return null;
  return (
    <section className="section">
      <div className="container-editorial">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-16">
          {block.image ? (
            <div
              className={cn(
                'media-frame relative aspect-[4/3] w-full lg:col-span-6',
                block.imageSide === 'right' && 'lg:order-2'
              )}
            >
              <Image
                src={block.image}
                alt={block.imageAlt}
                fill
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover object-center"
              />
            </div>
          ) : null}
          <div className={block.image ? 'lg:col-span-6' : 'lg:col-span-8'}>
            {block.eyebrow ? <p className="eyebrow">{block.eyebrow}</p> : null}
            {block.title ? <h2 className="mt-5 text-h2">{block.title}</h2> : null}
            {block.text
              ? block.text.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index} className="mt-5 max-w-prose text-body-lg text-muted-foreground">
                    {paragraph}
                  </p>
                ))
              : null}
            {block.ctaLabel && block.ctaHref ? (
              <SmartLink
                href={block.ctaHref}
                className="link-underline mt-8 inline-block text-nav font-medium uppercase"
              >
                {block.ctaLabel}
              </SmartLink>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
