import type { MetadataRoute } from 'next';

import { getCachedCatalogue } from '@/app/db/queries/catalogue';
import { getSettings } from '@/app/db/queries/settings';
import { policyPages } from '@/app/lib/settings';
import { siteUrl } from '@/app/lib/site';

// Read through the tagged catalogue cache, so studio changes show here at once.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [{ categories, products }, settings] = await Promise.all([
    getCachedCatalogue(),
    getSettings(),
  ]);
  return [
    ...['', '/shop', '/collections', '/about', '/contact'].map((path) => ({ url: base + path })),
    ...policyPages(settings).map((policy) => ({ url: `${base}/policies/${policy.slug}` })),
    ...categories.map((category) => ({ url: `${base}/collections/${category.slug}` })),
    ...products.map((product) => ({
      url: `${base}/products/${product.slug}`,
      lastModified: product.updated_at,
    })),
  ];
}
