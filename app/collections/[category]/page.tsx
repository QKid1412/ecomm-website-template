import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageHeader } from '@/app/components/layout/PageHeader';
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

  return {
    title: category.name,
    description: category.description || `Shop ${category.name}.`,
    alternates: { canonical: `/collections/${category.slug}` },
    openGraph: {
      title: category.name,
      description: category.description || undefined,
    },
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

  return (
    <>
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
            eyebrow="Between batches"
            title={`No ${category.name.toLowerCase()} are finished right now`}
            description="This collection is restocked a few times a year. The rest of the catalogue is open in the meantime."
            action={{ href: '/shop', label: 'Shop all products' }}
            secondaryAction={{ href: '/collections', label: 'Other collections' }}
          />
        )}
      </div>
    </>
  );
}
