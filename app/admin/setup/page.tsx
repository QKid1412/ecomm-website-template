import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { EmptyState } from '@/app/components/ui/states';
import { hasAdmin, ownerSetupConfigured } from '@/app/lib/auth/owner';
import { getSessionUser, getUserRoles } from '@/app/lib/auth/server';

import { OwnerSetupForm } from './OwnerSetupForm';

export const metadata: Metadata = {
  title: 'Set up the studio',
  robots: { index: false, follow: false },
};

/**
 * First-run fallback: with OWNER_SETUP_TOKEN set and no admin yet, the signed-in account that
 * enters it becomes the admin. Outside the (studio) group, so its gate does not apply here.
 */
export default async function OwnerSetupPage() {
  if (!ownerSetupConfigured()) notFound();
  const user = await getSessionUser();
  if (!user) redirect('/auth?redirectTo=%2Fadmin%2Fsetup');
  if ((await getUserRoles(user.id)).includes('admin')) redirect('/admin');

  if (await hasAdmin()) {
    return (
      <div className="container-editorial section">
        <EmptyState
          eyebrow="Studio"
          title="This store already has an administrator"
          description="The setup code only works before anyone runs the studio. Ask an administrator for access, then remove OWNER_SETUP_TOKEN from your hosting settings."
          action={{ href: '/', label: 'Back to the shop' }}
        />
      </div>
    );
  }

  return (
    <div className="container-editorial section">
      <div className="mx-auto max-w-md">
        <p className="eyebrow mb-4">Studio</p>
        <h1 className="text-h2">Set up your studio</h1>
        <p className="mt-4 text-body text-muted-foreground">
          You are signed in as {user.email}. Enter the setup code to make this account the store’s
          administrator. It works once, while the store has no administrator; remove
          OWNER_SETUP_TOKEN afterwards.
        </p>
        <OwnerSetupForm />
      </div>
    </div>
  );
}
