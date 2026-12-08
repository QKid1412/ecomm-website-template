import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ActivityList } from '@/app/components/studio/ActivityList';
import { ProductEditor } from '@/app/components/studio/ProductEditor';
import { ProductStatusBadge, StudioHeader } from '@/app/components/studio/StudioHeader';
import { Button } from '@/app/components/ui/button';
import { getRecentEvents, getStudioCategories, getStudioProduct } from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';
import { isUuid } from '@/app/lib/validation';

export const metadata = { title: 'Edit product' };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/products/${id}`);
  if (!isUuid(id)) notFound();
  const [product, categories, events] = await Promise.all([
    getStudioProduct(id),
    getStudioCategories(),
    getRecentEvents(20, { type: 'product', id }),
  ]);
  if (!product) notFound();

  return (
    <>
      <StudioHeader
        title={product.name}
        breadcrumbs={[
          { label: 'Studio', href: '/admin' },
          { label: 'Products', href: '/admin/products' },
          { label: product.name },
        ]}
        actions={
          <>
            <ProductStatusBadge status={product.status} />
            <Button asChild variant="outline">
              <Link href={`/admin/products/${product.id}/preview`} target="_blank">
                Preview
              </Link>
            </Button>
            {product.status !== 'draft' ? (
              <Link
                href={`/products/${product.slug}`}
                target="_blank"
                className="text-body-sm link-underline"
              >
                View in shop
              </Link>
            ) : null}
          </>
        }
      />
      {/* Remounts after each save, so the form starts from what was stored. */}
      <ProductEditor key={product.updatedAt} product={product} categories={categories} />
      <section className="mt-8 border border-border bg-background p-4" aria-labelledby="history">
        <h2 id="history" className="eyebrow mb-3">
          History
        </h2>
        <ActivityList events={events} />
      </section>
    </>
  );
}
