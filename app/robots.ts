import type { MetadataRoute } from 'next';

import { siteUrl } from '@/app/lib/site';

/** Personal and transactional pages stay out of search results. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/account',
        '/admin',
        '/auth',
        '/cart',
        '/checkout',
        '/orders',
        '/payment-success',
        '/settings',
        '/wishlist',
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
