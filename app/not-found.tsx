import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { getSettings } from '@/app/db/queries/settings';
import { getSessionUser } from '@/app/lib/auth/server';

import { EmptyState } from './components/ui/states';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

/**
 * A signed-in customer who opens the studio is told why (the response is still a 404, so the
 * studio's pages are not confirmed to anyone outside it); everyone else sees the shop's 404.
 */
export default async function NotFound() {
  const path = (await headers()).get('x-store-path') ?? '';
  const studio = path === '/admin' || path.startsWith('/admin/');
  if (studio && (await getSessionUser())) {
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
        description="The link may be old, or the product may have moved to another collection."
        action={{ href: '/shop', label: 'Shop all products' }}
        secondaryAction={{ href: '/', label: 'Back home' }}
      />
    </div>
  );
}
