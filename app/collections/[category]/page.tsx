import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageHeader } from '@/app/components/layout/PageHeader';
import { BreadcrumbJsonLd } from '@/app/components/seo/JsonLd';
import { ShopBrowser } from '@/app/components/shop/ShopBrowser';
import { EmptyState } from '@/app/components/ui/states';
import { pluralize } from '@/app/lib/format';
import { getCategories, getCategoryBySlug, getProducts } from '@/app/db/queries/catalogue';

interface PageProps {
  params: Promise<{ category: string }>;
}

export const revalidate = 300;

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((category) => ({ category: category.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await getCategoryBySlug(slug);

  if (!category) {
    return { title: 'Collection not found' };
  }

  const title = category.seo_title || category.name;
  const description = category.seo_description || category.description || `Shop ${category.name}.`;
  return {
    title,
    description,
    alternates: { canonical: `/collections/${category.slug}` },
    openGraph: { title, description, url: `/collections/${category.slug}` },
  };
}

export default async function CategoryPage({ params }: PageProps) {
  const { category: slug } = await params;
  const category = await getCategoryBySlug(slug);

  if (!category) notFound();

  const [products, categories] = await Promise.all([
    getProducts({ categoryId: category.id }),
    getCategories(),
  ]);

  const crumbs = [
    { label: 'Home', href: '/' },
    { label: 'Collections', href: '/collections' },
    { label: category.name },
  ];

  return (
    <>
      <BreadcrumbJsonLd items={crumbs} path={`/collections/${category.slug}`} />
      <PageHeader
        eyebrow="Collection"
        title={category.name}
        description={category.description || undefined}
        meta={products.length > 0 ? pluralize(products.length, 'product') : undefined}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Collections', href: '/collections' },
          { label: category.name },
        ]}
      />

      <div className="container-editorial section">
        {products.length > 0 ? (
          <ShopBrowser products={products} categories={categories} lockedCategoryId={category.id} />
        ) : (
          <EmptyState
            eyebrow="Coming soon"
            title={`Nothing in ${category.name} right now`}
            description="New products are on their way. The rest of the shop is open in the meantime."
            action={{ href: '/shop', label: 'Shop all products' }}
            secondaryAction={{ href: '/collections', label: 'Other collections' }}
          />
        )}
      </div>
    </>
  );
}
