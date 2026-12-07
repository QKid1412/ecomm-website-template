import { ProductEditor } from '@/app/components/studio/ProductEditor';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getStudioCategories } from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';

export const metadata = { title: 'New product' };

export default async function NewProductPage() {
  await requireAdminPage('/admin/products/new');
  const categories = await getStudioCategories();
  return (
    <>
      <StudioHeader
        title="New product"
        description="Starts as a draft: nothing appears in the shop until you set it to Active."
        breadcrumbs={[
          { label: 'Studio', href: '/admin' },
          { label: 'Products', href: '/admin/products' },
          { label: 'New product' },
        ]}
      />
      <ProductEditor categories={categories} />
    </>
  );
}
