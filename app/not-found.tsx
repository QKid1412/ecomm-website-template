import type { Metadata } from 'next';

import { EmptyState } from './components/ui/states';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

export default function NotFound() {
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
