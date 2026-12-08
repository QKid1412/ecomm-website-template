import type { Metadata } from 'next';

import { CollectionBlocks } from './components/home/CollectionBlocks';
import { EditorialBand } from './components/home/EditorialBand';
import { Hero } from './components/home/Hero';
import { ImageText } from './components/home/ImageText';
import { Promises } from './components/home/Promises';
import { StorySection } from './components/home/StorySection';
import { Testimonials } from './components/home/Testimonials';
import { Newsletter } from './components/layout/Newsletter';
import { ProductGrid } from './components/product/ProductGrid';
import { absoluteUrl, JsonLd } from './components/seo/JsonLd';
import { SectionHeading } from './components/ui/section-heading';
import { getStorefrontSettings } from './db/queries/settings';
import {
  getActiveProductsInOrder,
  getCollectionsWithCovers,
  getFeaturedProducts,
  getProducts,
} from './db/queries/catalogue';
import { enabledSections, type HomeSectionType, SOCIAL_NETWORKS } from './lib/settings';
import { siteUrl } from './lib/site';

// The title and description default to the store's own (app/layout.tsx).
export const metadata: Metadata = { alternates: { canonical: '/' } };

// The catalogue changes rarely; revalidate rather than render on every request.
export const revalidate = 300;

export default async function HomePage() {
  const settings = await getStorefrontSettings();
  const { home } = settings;
  const sections = enabledSections(settings);
  const shows = (type: HomeSectionType) => sections.includes(type);

  const [featured, collections, newest] = await Promise.all([
    shows('featured')
      ? home.featured.productIds.length
        ? getActiveProductsInOrder(home.featured.productIds)
        : getFeaturedProducts(4)
      : [],
    shows('collections') ? getCollectionsWithCovers() : [],
    shows('products') ? getProducts({ limit: home.products.count + 8, newest: true }) : [],
  ]);

  // Chosen collections in the chosen order; none chosen shows them all.
  const chosen = home.collections.categoryIds;
  const shownCollections = chosen.length
    ? chosen
        .map((id) => collections.find((collection) => collection.id === id))
        .filter((collection) => collection !== undefined)
    : collections;

  // Products already featured above are not repeated in the latest products.
  const featuredIds = new Set(featured.map((product) => product.id));
  const latest = newest
    .filter((product) => !featuredIds.has(product.id))
    .slice(0, home.products.count);

  const sameAs = (Object.keys(SOCIAL_NETWORKS) as (keyof typeof SOCIAL_NETWORKS)[])
    .map((network) => settings.social[network])
    .filter(Boolean);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: settings.name,
    description: settings.seo.description || settings.tagline,
    url: siteUrl(),
    ...(settings.brand.logo ? { logo: absoluteUrl(settings.brand.logo) } : {}),
    ...(settings.brand.shareImage ? { image: absoluteUrl(settings.brand.shareImage) } : {}),
    ...(settings.contactEmail ? { email: settings.contactEmail } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };

  const render: Record<HomeSectionType, () => React.ReactNode> = {
    hero: () => <Hero hero={settings.hero} />,
    featured: () =>
      featured.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <SectionHeading
              eyebrow={home.featured.eyebrow || undefined}
              title={home.featured.title || 'Featured'}
              action={{ href: '/shop', label: 'View all' }}
            />
            <ProductGrid className="mt-12 sm:mt-16" products={featured} priorityCount={2} />
          </div>
        </section>
      ) : null,
    collections: () =>
      shownCollections.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <SectionHeading
              eyebrow={home.collections.eyebrow || undefined}
              title={home.collections.title || 'Collections'}
              action={{ href: '/collections', label: 'All collections' }}
            />
            <CollectionBlocks className="mt-12 sm:mt-16" collections={shownCollections} />
          </div>
        </section>
      ) : null,
    story: () => <StorySection story={settings.story} />,
    quote: () => <EditorialBand quote={settings.quote} />,
    products: () =>
      latest.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <SectionHeading
              eyebrow={home.products.eyebrow || undefined}
              title={home.products.title || 'Latest products'}
              action={{ href: '/shop?sort=newest', label: 'Shop everything' }}
            />
            <ProductGrid className="mt-12 sm:mt-16" products={latest} />
          </div>
        </section>
      ) : null,
    imageText: () => <ImageText block={home.imageText} />,
    testimonials: () => <Testimonials block={home.testimonials} />,
    promises: () => <Promises promises={settings.promises} />,
    newsletter: () => (
      <section className="section border-y border-border bg-surface-muted">
        <div className="container-editorial">
          <Newsletter className="mx-auto" />
        </div>
      </section>
    ),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      {sections.map((type) => (
        <div key={type} data-section={type} className="contents">
          {render[type]()}
        </div>
      ))}
    </>
  );
}
