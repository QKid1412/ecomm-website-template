import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ProductView } from '@/app/components/product/ProductView';
import { getProducts, getProductsByIds } from '@/app/db/queries/catalogue';
import { getRatingSummary } from '@/app/db/queries/reviews';
import { requireAdminPage } from '@/app/lib/auth/server';
import { isUuid } from '@/app/lib/validation';

export const metadata = { title: 'Preview' };

/** The saved product exactly as the shop renders it, whatever its status. */
export default async function PreviewProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/products/${id}/preview`);
  if (!isUuid(id)) notFound();
  const [product] = await getProductsByIds([id]);
  if (!product) notFound();
  const [related, rating] = await Promise.all([
    product.category_id
      ? getProducts({ categoryId: product.category_id, excludeId: product.id, limit: 4 })
      : [],
    getRatingSummary(product.id),
  ]);

  return (
    <>
      <p
        role="status"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-gold/50 bg-background px-4 py-2 text-body-sm"
      >
        <span>
          Preview of the saved product ({product.status}). Unsaved edits are not shown; buying is
          disabled here.
        </span>
        <Link href={`/admin/products/${product.id}`} className="link-underline">
          Back to editing
        </Link>
      </p>
      <div className="bg-background">
        <ProductView product={product} related={related} rating={rating} preview />
      </div>
    </>
  );
}
