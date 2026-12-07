'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { PageHeader } from '@/app/components/layout/PageHeader';
import { ProductGrid } from '@/app/components/product/ProductGrid';
import { EmptyState, ProductGridSkeleton } from '@/app/components/ui/states';
import { useAuth } from '@/app/context/AuthContext';
import { pluralize } from '@/app/lib/format';
import { useStore } from '@/app/lib/store';

export default function WishlistPage() {
  const { wishlist, fetchWishlist, isLoading } = useStore();
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth?redirectTo=%2Fwishlist');
      return;
    }
    if (user) fetchWishlist();
  }, [user, loading, router, fetchWishlist]);

  const products = wishlist.map((item) => item.product);

  return (
    <>
      <PageHeader
        eyebrow="Saved"
        title="Your wishlist"
        description="Products you have set aside. They stay here across devices while you decide."
        meta={products.length > 0 ? pluralize(products.length, 'product') : undefined}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Wishlist' }]}
      />

      <div className="container-editorial section">
        {loading || (isLoading && products.length === 0) ? (
          <ProductGridSkeleton count={3} />
        ) : products.length > 0 ? (
          <ProductGrid products={products} priorityCount={2} />
        ) : (
          <EmptyState
            eyebrow="Empty"
            title="Nothing saved yet"
            description="Tap the heart on any product to keep it here while you think about it."
            action={{ href: '/shop', label: 'Shop all products' }}
            secondaryAction={{ href: '/collections', label: 'Browse collections' }}
          />
        )}
      </div>
    </>
  );
}
