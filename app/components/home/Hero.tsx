import Link from 'next/link';

import type { StoreSettings } from '@/app/lib/settings';

/** Type-led: banners never borrow product photography, which belongs to the products. */
export function Hero({ hero }: { hero: StoreSettings['hero'] }) {
  return (
    <section className="border-b border-border">
      <div className="container-editorial py-20 sm:py-28 lg:py-36">
        <div className="grid gap-14 lg:grid-cols-12 lg:items-end lg:gap-16">
          <div className={hero.highlights.length ? 'lg:col-span-8' : 'lg:col-span-12'}>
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
              <Link
                href="/shop"
                className="inline-flex h-14 items-center rounded-md border border-foreground bg-foreground px-9 text-nav font-medium uppercase text-background transition-colors duration-base ease-soft hover:bg-transparent hover:text-foreground"
              >
                {hero.primaryCta}
              </Link>
              {hero.secondaryCta ? (
                <Link href="/about" className="link-underline text-nav font-medium uppercase">
                  {hero.secondaryCta}
                </Link>
              ) : null}
            </div>
          </div>

          {hero.highlights.length ? (
            <dl className="border-t border-foreground lg:col-span-4 animate-fade delay-3">
              {hero.highlights.map((item) => (
                <div key={item.title} className="border-b border-border py-5">
                  <dt className="font-serif text-h4">{item.title}</dt>
                  {item.text ? (
                    <dd className="mt-1 text-body-sm text-muted-foreground">{item.text}</dd>
                  ) : null}
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </section>
  );
}
