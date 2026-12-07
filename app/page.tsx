import type { Metadata } from 'next';

import { CollectionBlocks } from './components/home/CollectionBlocks';
import { EditorialBand } from './components/home/EditorialBand';
import { Hero } from './components/home/Hero';
import { Promises } from './components/home/Promises';
import { StorySection } from './components/home/StorySection';
import { ProductGrid } from './components/product/ProductGrid';
import { SectionHeading } from './components/ui/section-heading';
import { getSettings } from './db/queries/settings';
import { getCollectionsWithCovers, getFeaturedProducts, getProducts } from './db/queries/catalogue';
import { siteUrl } from './lib/site';

// The title and description default to the store's own (app/layout.tsx).
export const metadata: Metadata = { alternates: { canonical: '/' } };

// The catalogue changes rarely; revalidate rather than render on every request.
export const revalidate = 300;

export default async function HomePage() {
  const [settings, featured, collections, allProducts] = await Promise.all([
    getSettings(),
    getFeaturedProducts(4),
    getCollectionsWithCovers(),
    getProducts({ limit: 12 }),
  ]);

  const featuredIds = new Set(featured.map((product) => product.id));
  const alsoNew = allProducts.filter((product) => !featuredIds.has(product.id)).slice(0, 4);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: settings.name,
    description: settings.seo.description || settings.tagline,
    url: siteUrl(),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Hero hero={settings.hero} />

      {featured.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <SectionHeading
              eyebrow="Featured"
              title="Our most-loved products"
              action={{ href: '/shop', label: 'View all' }}
            />
            <ProductGrid className="mt-12 sm:mt-16" products={featured} priorityCount={2} />
          </div>
        </section>
      ) : null}

      <StorySection story={settings.story} />

      {collections.length > 0 ? (
        <section className="section-bottom">
          <div className="container-editorial">
            <SectionHeading
              eyebrow="Collections"
              title="Find your way in"
              action={{ href: '/collections', label: 'All collections' }}
            />
            <CollectionBlocks className="mt-12 sm:mt-16" collections={collections} />
          </div>
        </section>
      ) : null}

      <EditorialBand quote={settings.quote} />

      {alsoNew.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <SectionHeading
              eyebrow="Just in"
              title="Recently added"
              action={{ href: '/shop', label: 'Shop everything' }}
            />
            <ProductGrid className="mt-12 sm:mt-16" products={alsoNew} />
          </div>
        </section>
      ) : null}

      <Promises promises={settings.promises} />
    </>
  );
}
