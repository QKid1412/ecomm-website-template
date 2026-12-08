'use client';

import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'sonner';

import { formatPrice } from '@/app/lib/format';
import { useStore } from '@/app/lib/store';
import type { Product } from '@/app/lib/types';
import { useUIStore } from '@/app/lib/ui-store';
import { cn, getProductImage } from '@/app/lib/utils';
import { defaultVariant } from '@/app/lib/variants';
import { WishlistButton } from '@/app/components/product/WishlistButton';

interface ProductCardProps {
  product: Product;
  /** Priority is reserved for the first row above the fold. */
  priority?: boolean;
  /** Passed to next/image so each grid only downloads what it renders. */
  sizes?: string;
  className?: string;
}

function secondaryImage(product: Product): string | null {
  const images = [...(product.product_images ?? [])].sort(
    (a, b) => a.display_order - b.display_order
  );
  const primary = getProductImage(product);
  return images.find((image) => image.image_url !== primary)?.image_url ?? null;
}

/**
 * The product card is mostly photograph. Type sits underneath in a fixed
 * rhythm — category, name, price — so a grid reads as one object.
 *
 * The image is covered by a decorative link and the product name carries the
 * accessible link, which keeps quick-add and wishlist as siblings rather than
 * interactive elements nested inside an anchor.
 */
export function ProductCard({
  product,
  priority = false,
  sizes = '(min-width: 1280px) 22vw, (min-width: 1024px) 30vw, (min-width: 640px) 45vw, 50vw',
  className,
}: ProductCardProps) {
  const addToCart = useStore((state) => state.addToCart);
  const openCart = useUIStore((state) => state.openCart);

  const href = `/products/${product.slug}`;
  // Quick add only for a product without options; otherwise the shopper chooses on its page.
  const quickVariant = defaultVariant(product);
  const priceVaries = new Set(product.variants.map((variant) => variant.price)).size > 1;
  const image = getProductImage(product);
  const hoverImage = secondaryImage(product);
  const soldOut = typeof product.stock === 'number' && product.stock <= 0;

  const handleQuickAdd = () => {
    if (!quickVariant) return;
    if (addToCart(product, quickVariant) === 0) {
      toast.error(`Your bag already holds all ${quickVariant.stock} available`);
    } else {
      toast.success(`${product.name} added to your bag`);
    }
    openCart();
  };

  return (
    <article className={cn('group relative', className)}>
      <div className="media-frame aspect-product w-full">
        <Image
          src={image}
          alt={product.name}
          fill
          sizes={sizes}
          priority={priority}
          className={cn(
            'object-cover object-center transition-[opacity,transform] duration-slow ease-editorial',
            hoverImage
              ? 'group-hover:opacity-0'
              : 'group-hover:scale-[1.03] motion-reduce:group-hover:scale-100'
          )}
        />

        {hoverImage ? (
          <Image
            src={hoverImage}
            alt=""
            aria-hidden="true"
            fill
            sizes={sizes}
            className="object-cover object-center opacity-0 transition-opacity duration-slow ease-editorial group-hover:opacity-100"
          />
        ) : null}

        {/* Decorative: the accessible link is on the product name below. */}
        <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-10" />

        {soldOut ? (
          <span className="absolute left-0 top-0 z-20 bg-background/90 px-3 py-1.5 text-label font-medium uppercase text-foreground">
            Sold out
          </span>
        ) : null}

        <div className="absolute right-2 top-2 z-20 transition-opacity duration-base md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
          <WishlistButton productId={product.id} productName={product.name} onImage />
        </div>

        {!soldOut && quickVariant && quickVariant.stock > 0 ? (
          <div className="absolute inset-x-0 bottom-0 z-20 hidden translate-y-full opacity-0 transition-[opacity,transform] duration-base ease-editorial focus-within:translate-y-0 focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 md:block">
            <button
              type="button"
              onClick={handleQuickAdd}
              className="w-full bg-background/95 py-3.5 text-nav font-medium uppercase text-foreground backdrop-blur-[2px] transition-colors duration-fast hover:bg-foreground hover:text-background"
            >
              Quick add
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-4 space-y-1.5">
        {product.categories?.name ? <p className="eyebrow">{product.categories.name}</p> : null}
        <h3 className="font-serif text-[1.125rem] leading-snug">
          <Link href={href} className="link-underline">
            {product.name}
          </Link>
        </h3>
        <p className="text-price tabular-nums text-foreground">
          {priceVaries ? `From ${formatPrice(product.price)}` : formatPrice(product.price)}
        </p>
      </div>
    </article>
  );
}
