import { siteUrl } from '@/app/lib/site';

/** Structured data for search engines. `<` is escaped so text can never close the script. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

/** An absolute URL for a path on this site (structured data and share images need them). */
export const absoluteUrl = (path: string) => (path.startsWith('/') ? `${siteUrl()}${path}` : path);

/** A BreadcrumbList for the trail shown on the page; the last crumb is the page itself. */
export function BreadcrumbJsonLd({
  items,
  path,
}: {
  items: { label: string; href?: string }[];
  path: string;
}) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.label,
          item: absoluteUrl(item.href ?? path),
        })),
      }}
    />
  );
}
