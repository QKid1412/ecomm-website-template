import Link from 'next/link';

import type { StoreSettings } from '@/app/lib/settings';

/** A pause between product sections, set in type alone. Hidden when the quote is empty. */
export function EditorialBand({ quote }: { quote: StoreSettings['quote'] }) {
  if (!quote.text) return null;
  return (
    <section className="bg-surface-inverse text-background">
      <div className="container-editorial py-20 sm:py-28">
        <figure className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <blockquote className="font-serif text-h1 font-light leading-[1.1] lg:col-span-9">
            &ldquo;{quote.text}&rdquo;
          </blockquote>
          <figcaption className="lg:col-span-3 lg:pb-2">
            {quote.attribution ? (
              <span className="block text-label font-medium uppercase text-background/70">
                {quote.attribution}
              </span>
            ) : null}
            <Link
              href="/collections"
              className="link-underline mt-5 inline-block text-nav font-medium uppercase"
            >
              View all collections
            </Link>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
