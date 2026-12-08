import { SettingsEditor } from '@/app/components/studio/SettingsEditor';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getSettings } from '@/app/db/queries/settings';
import { listProductChoices, listStudioCategories } from '@/app/db/queries/studio';
import { requireAdminPage } from '@/app/lib/auth/server';
import { pluralize } from '@/app/lib/format';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireAdminPage('/admin/settings');
  const [settings, products, categories] = await Promise.all([
    getSettings(),
    listProductChoices(),
    listStudioCategories(),
  ]);
  return (
    <>
      <StudioHeader
        title="Settings"
        description="The store's name, brand, theme, home page, the texts on its pages, and how shipping is charged."
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Settings' }]}
      />
      <SettingsEditor
        initial={settings}
        choices={{
          products: products.map((product) => ({
            id: product.id,
            name: product.name,
            note: product.status === 'active' ? undefined : 'draft: not shown until on sale',
          })),
          categories: categories.map((category) => ({
            id: category.id,
            name: category.name,
            note: category.active ? pluralize(category.active, 'product') : 'nothing on sale',
          })),
        }}
      />
    </>
  );
}
