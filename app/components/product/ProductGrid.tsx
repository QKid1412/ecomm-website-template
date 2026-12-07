'use client';

import type { Product } from '@/app/lib/types';
import { cn } from '@/app/lib/utils';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  products: Product[];
  /** Columns at the largest breakpoint. Two columns are kept on mobile. */
  columns?: 3 | 4;
  /** Number of leading cards that should load eagerly. */
  priorityCount?: number;
  className?: string;
}

export function ProductGrid({
  products,
  columns = 4,
  priorityCount = 0,
  className,
}: ProductGridProps) {
  const sizes =
    columns === 4
      ? '(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 47vw'
      : '(min-width: 768px) 30vw, 47vw';

  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 sm:gap-y-16 md:grid-cols-3',
        columns === 4 && 'xl:grid-cols-4',
        className
      )}
    >
      {products.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          sizes={sizes}
          priority={index < priorityCount}
        />
      ))}
    </div>
  );
}
