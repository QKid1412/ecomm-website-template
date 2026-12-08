import type { Metadata } from 'next';

import { getSettings } from '@/app/db/queries/settings';
import { getSessionUser, getUserRoles } from '@/app/lib/auth/server';

import { EmptyState } from '../components/ui/states';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

/**
 * Studio 404s. The studio's pages live in the (studio) route group, so a refusal from its
 * layout lands here rather than in the storefront's static 404. A signed-in customer is told
 * why (still a 404, so nothing about the studio is confirmed to visitors); an administrator who
 * followed a stale link sees a plain studio 404.
 */
export default async function StudioNotFound() {
  const user = await getSessionUser();
  const admin = user ? (await getUserRoles(user.id)).includes('admin') : false;
  if (user && !admin) {
    const { name } = await getSettings();
    return (
      <div className="container-editorial section">
        <EmptyState
          eyebrow="Studio"
          title={`The studio is for the ${name} team`}
          description="Your account does not have studio access. If you run this store, sign in with the owner's email address."
          action={{ href: '/shop', label: 'Shop all products' }}
          secondaryAction={{ href: '/account', label: 'Your account' }}
        />
      </div>
    );
  }

  return (
    <div className="container-editorial section">
      <EmptyState
        eyebrow="404"
        title="This page has been put away"
        description="It may have been deleted, or the link may be old."
        action={{
          href: admin ? '/admin' : '/shop',
          label: admin ? 'Back to the studio' : 'Shop all products',
        }}
      />
    </div>
  );
}
