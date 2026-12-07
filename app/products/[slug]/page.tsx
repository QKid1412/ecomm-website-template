import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';

import { ProductView } from '@/app/components/product/ProductView';
import { getProductBySlug, getProducts, getProductSlugById } from '@/app/db/queries/catalogue';
import { getRatingSummary } from '@/app/db/queries/reviews';
import { getProductImage } from '@/app/lib/utils';
import { isUuid } from '@/app/lib/validation';

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * The product at its canonical slug. An old /products/<uuid> link redirects permanently; a draft is
 * not found; an archived product keeps its page, marked no longer available and not for sale.
 */
async function loadProduct(slug: string) {
  const product = await getProductBySlug(slug);
  if (!product && isUuid(slug)) {
    const canonical = await getProductSlugById(slug);
    if (canonical) permanentRedirect(`/products/${canonical}`);
  }
  if (!product || product.status === 'draft') notFound();
  return product;
}

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const product = await loadProduct((await params).slug);
  const image = getProductImage(product);
  const title = product.seo_title || product.name;
  const description = product.seo_description || product.description?.slice(0, 160) || product.name;

  return {
    title,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    // Archived products keep their page for old links and orders, but leave search results.
    robots: product.status === 'archived' ? { index: false } : undefined,
    openGraph: {
      type: 'website',
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const product = await loadProduct((await params).slug);
  const [related, rating] = await Promise.all([
    product.category_id
      ? getProducts({ categoryId: product.category_id, excludeId: product.id, limit: 4 })
      : [],
    getRatingSummary(product.id),
  ]);
  return <ProductView product={product} related={related} rating={rating} />;
}
