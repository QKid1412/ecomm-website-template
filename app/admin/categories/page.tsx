import { CategoryManager } from '@/app/components/studio/CategoryManager';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { listStudioCategories } from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';

export const metadata = { title: 'Collections' };

export default async function CategoriesPage() {
  await requireAdminPage('/admin/categories');
  const categories = await listStudioCategories();
  return (
    <>
      <StudioHeader
        title="Collections"
        description="How the shop groups its products, in the order customers see them."
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Collections' }]}
      />
      <CategoryManager categories={categories} />
    </>
  );
}
