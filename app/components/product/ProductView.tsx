import { ProductGallery } from '@/app/components/product/ProductGallery';
import { ProductGrid } from '@/app/components/product/ProductGrid';
import { ProductPurchase } from '@/app/components/product/ProductPurchase';
import { ProductReviews } from '@/app/components/product/ProductReviews';
import { Accordion, AccordionItem } from '@/app/components/ui/accordion';
import { absoluteUrl, BreadcrumbJsonLd, JsonLd } from '@/app/components/seo/JsonLd';
import { Breadcrumb } from '@/app/components/ui/breadcrumb';
import { SectionHeading } from '@/app/components/ui/section-heading';
import { Notice } from '@/app/components/ui/states';
import { getStorefrontSettings } from '@/app/db/queries/settings';
import { formatPrice, STORE_CURRENCY } from '@/app/lib/format';
import { siteUrl } from '@/app/lib/site';
import type { Product, ProductImage } from '@/app/lib/types';
import { getProductImage } from '@/app/lib/utils';

/**
 * The product page body, shared by the shop and the studio preview so a preview is exactly what
 * customers will see. In a preview the purchase panel is shown but inert, and no structured data
 * is emitted.
 */
export async function ProductView({
  product,
  related,
  rating,
  preview = false,
}: {
  product: Product;
  related: Product[];
  rating: { average: number | null; count: number };
  preview?: boolean;
}) {
  const settings = await getStorefrontSettings();
  const archived = product.status === 'archived';
  const prices = product.variants.map((variant) => variant.price);
  const priceVaries = new Set(prices).size > 1;

  const images = [...(product.product_images ?? [])]
    .sort((a: ProductImage, b: ProductImage) => a.display_order - b.display_order)
    .map((image: ProductImage) => ({ id: image.id, url: image.image_url, alt: image.alt_text }));

  if (images.length === 0) {
    images.push({ id: 'primary', url: getProductImage(product), alt: null });
  }

  const tags = (product.product_tags ?? []).map((productTag) => productTag.tags).filter(Boolean);

  const crumbs = [
    { label: 'Home', href: '/' },
    { label: 'Shop', href: '/shop' },
    ...(product.categories
      ? [{ label: product.categories.name, href: `/collections/${product.categories.slug}` }]
      : []),
    { label: product.name },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: images.map((image) => absoluteUrl(image.url)),
    brand: { '@type': 'Brand', name: settings.name },
    category: product.categories?.name,
    url: `${siteUrl()}/products/${product.slug}`,
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: STORE_CURRENCY,
      availability: archived
        ? 'https://schema.org/Discontinued'
        : product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
    ...(rating.average === null
      ? {}
      : {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: rating.average,
            reviewCount: rating.count,
          },
        }),
  };

  return (
    <>
      {preview ? null : (
        // Escapes `<`: names and descriptions are studio text and must never close the script.
        <JsonLd data={jsonLd} />
      )}

      <BreadcrumbJsonLd items={crumbs} path={`/products/${product.slug}`} />
      <div className="container-editorial pt-8">
        <Breadcrumb items={crumbs} />
      </div>

      <div className="container-editorial pb-section pt-8 sm:pt-10">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <ProductGallery images={images} productName={product.name} />
          </div>

          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-[calc(var(--header-h)+2rem)]">
              {product.categories?.name ? (
                <p className="eyebrow">{product.categories.name}</p>
              ) : null}

              <h1 className="mt-4 text-h2">{product.name}</h1>

              <p className="mt-4 text-price-lg tabular-nums">
                {priceVaries ? `From ${formatPrice(product.price)}` : formatPrice(product.price)}
              </p>

              {product.description ? (
                <p className="mt-6 max-w-measure text-body-lg text-muted-foreground">
                  {product.description}
                </p>
              ) : null}

              {/* In a preview the panel is shown as customers will see it, but cannot be used. */}
              <div className="mt-8" inert={preview}>
                {archived ? (
                  <Notice tone="error">
                    No longer available. This product has been retired; it stays here for anyone who
                    owns one.
                  </Notice>
                ) : (
                  <ProductPurchase product={product} />
                )}
              </div>

              <Accordion className="mt-10">
                <AccordionItem title="Details" defaultOpen>
                  <ul className="space-y-2">
                    {product.categories?.name ? (
                      <li>Collection — {product.categories.name}</li>
                    ) : null}
                    <li>
                      {(product.stock ?? 0) > 0
                        ? `${product.stock} currently available`
                        : 'Currently out of stock'}
                    </li>
                    {tags.length > 0 ? (
                      <li>Notes — {tags.map((tag) => tag.name).join(', ')}</li>
                    ) : null}
                  </ul>
                </AccordionItem>

                {settings.policies.shipping ? (
                  <AccordionItem title="Shipping & returns">
                    <p className="whitespace-pre-line">{settings.policies.shipping}</p>
                  </AccordionItem>
                ) : null}

                {settings.policies.care ? (
                  <AccordionItem title="Care">
                    <p className="whitespace-pre-line">{settings.policies.care}</p>
                  </AccordionItem>
                ) : null}
              </Accordion>
            </div>
          </div>
        </div>
      </div>

      <ProductReviews productId={product.id} />

      {related.length > 0 ? (
        <section className="border-t border-border">
          <div className="container-editorial section">
            <SectionHeading
              eyebrow="You may also like"
              title={`More from ${product.categories?.name ?? 'the shop'}`}
              action={
                product.categories
                  ? {
                      href: `/collections/${product.categories.slug}`,
                      label: 'View collection',
                    }
                  : { href: '/shop', label: 'Shop all' }
              }
            />
            <ProductGrid className="mt-12 sm:mt-16" products={related} />
          </div>
        </section>
      ) : null}
    </>
  );
}
