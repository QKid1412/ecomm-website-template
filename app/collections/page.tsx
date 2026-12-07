import type { Metadata } from 'next';

import { CollectionBlocks } from '@/app/components/home/CollectionBlocks';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { EmptyState } from '@/app/components/ui/states';
import { getCollectionsWithCovers } from '@/app/db/queries/catalogue';

export const metadata: Metadata = {
  title: 'Collections',
  description: 'Browse the collections.',
  alternates: { canonical: '/collections' },
};

export const revalidate = 300;

export default async function CollectionsPage() {
  const collections = await getCollectionsWithCovers();

  return (
    <>
      <PageHeader
        eyebrow="Collections"
        title="Grouped by how they are made"
        description="Browse products by collection."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Collections' }]}
      />

      <div className="container-editorial section">
        {collections.length > 0 ? (
          <CollectionBlocks collections={collections} />
        ) : (
          <EmptyState
            eyebrow="Coming soon"
            title="Collections are being arranged"
            description="In the meantime, the full catalogue is open."
            action={{ href: '/shop', label: 'Shop all products' }}
          />
        )}
      </div>
    </>
  );
}
