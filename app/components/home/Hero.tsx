import Image from 'next/image';

import { buttonVariants } from '@/app/components/ui/button';
import { SmartLink } from '@/app/components/ui/smart-link';
import type { StoreSettings } from '@/app/lib/settings';
import { cn } from '@/app/lib/utils';

/** The opening banner: type-led, with an optional photograph beside the headline. */
export function Hero({ hero }: { hero: StoreSettings['hero'] }) {
  const withImage = Boolean(hero.image);
  const highlights = hero.highlights.length ? (
    <dl
      className={cn(
        'border-t border-foreground animate-fade delay-3',
        withImage ? 'mt-12 grid gap-x-6 sm:grid-cols-3' : 'lg:col-span-4'
      )}
    >
      {hero.highlights.map((item) => (
        <div key={item.title} className="border-b border-border py-5">
          <dt className="font-serif text-h4">{item.title}</dt>
          {item.text ? (
            <dd className="mt-1 text-body-sm text-muted-foreground">{item.text}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  ) : null;

  return (
    <section className="border-b border-border">
      <div
        className={cn(
          'container-editorial',
          withImage ? 'py-12 sm:py-16 lg:py-24' : 'py-20 sm:py-28 lg:py-36'
        )}
      >
        <div className="grid gap-12 lg:grid-cols-12 lg:items-end lg:gap-16">
          <div
            className={cn(
              withImage ? 'lg:col-span-6 lg:self-center' : '',
              !withImage && (hero.highlights.length ? 'lg:col-span-8' : 'lg:col-span-12')
            )}
          >
            {hero.eyebrow ? <p className="eyebrow animate-fade">{hero.eyebrow}</p> : null}
            <h1 className="mt-6 max-w-[14ch] text-display font-light animate-rise delay-1">
              {hero.title}
            </h1>
            {hero.subtitle ? (
              <p className="mt-8 max-w-prose text-body-lg text-muted-foreground animate-rise delay-2">
                {hero.subtitle}
              </p>
            ) : null}
            <div className="mt-10 flex flex-wrap items-center gap-6 animate-rise delay-3">
              <SmartLink href={hero.primaryHref} className={buttonVariants({ size: 'lg' })}>
                {hero.primaryCta}
              </SmartLink>
              {hero.secondaryCta && hero.secondaryHref ? (
                <SmartLink
                  href={hero.secondaryHref}
                  className="link-underline text-nav font-medium uppercase"
                >
                  {hero.secondaryCta}
                </SmartLink>
              ) : null}
            </div>
            {withImage ? highlights : null}
          </div>

          {withImage && hero.image ? (
            <div className="media-frame relative aspect-[4/5] w-full animate-fade delay-2 lg:col-span-6">
              <Image
                src={hero.image}
                alt={hero.imageAlt}
                fill
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover object-center"
              />
            </div>
          ) : (
            highlights
          )}
        </div>
      </div>
    </section>
  );
}
