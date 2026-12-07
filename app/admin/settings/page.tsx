import { SettingsEditor } from '@/app/components/studio/SettingsEditor';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { getSettings } from '@/app/db/queries/settings';
import { requireAdminPage } from '@/app/lib/auth/server';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireAdminPage('/admin/settings');
  const settings = await getSettings();
  return (
    <>
      <StudioHeader
        title="Settings"
        description="The store's name, theme, the texts on its pages, and how shipping is charged."
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Settings' }]}
      />
      <SettingsEditor initial={settings} />
    </>
  );
}
