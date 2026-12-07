import type { Metadata } from 'next';

import { PageHeader } from '@/app/components/layout/PageHeader';
import { ShopBrowser } from '@/app/components/shop/ShopBrowser';
import { EmptyState } from '@/app/components/ui/states';
import { pluralize } from '@/app/lib/format';
import { getCategories, getProducts } from '@/app/db/queries/catalogue';

export const metadata: Metadata = {
  title: 'Shop all products',
  description: 'Every product in one place.',
  alternates: { canonical: '/shop' },
};

export const revalidate = 300;

export default async function ShopPage() {
  const [products, categories] = await Promise.all([getProducts(), getCategories()]);

  return (
    <>
      <PageHeader
        eyebrow="Shop"
        title="All products"
        description="Everything in the shop, in one place."
        meta={products.length > 0 ? pluralize(products.length, 'product') : undefined}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Shop' }]}
      />

      <div className="container-editorial section">
        {products.length > 0 ? (
          <ShopBrowser products={products} categories={categories} />
        ) : (
          <EmptyState
            eyebrow="Restocking"
            title="The shelves are being refilled"
            description="New products are on their way. Check back soon."
            action={{ href: '/about', label: 'About us' }}
          />
        )}
      </div>
    </>
  );
}
