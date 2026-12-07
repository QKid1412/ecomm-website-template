'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/app/context/AuthContext';
import { useStore } from '@/app/lib/store';
import { cn } from '@/app/lib/utils';

interface WishlistButtonProps {
  productId: string;
  productName?: string;
  /** Sits on top of photography: needs its own contrast treatment. */
  onImage?: boolean;
  withLabel?: boolean;
  className?: string;
}

export function WishlistButton({
  productId,
  productName,
  onImage = false,
  withLabel = false,
  className,
}: WishlistButtonProps) {
  const [isSaved, setIsSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { wishlist, addToWishlist, removeFromWishlist } = useStore();
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    setIsSaved(wishlist.some((item) => item.product_id === productId));
  }, [wishlist, productId]);

  const toggle = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isLoading) return;

    if (!user) {
      toast.error('Sign in to save products to your wishlist');
      router.push(`/auth?redirectTo=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    try {
      setIsLoading(true);

      if (isSaved) {
        await removeFromWishlist(productId);
        toast.success('Removed from wishlist');
      } else {
        await addToWishlist(productId);
        toast.success('Saved to your wishlist');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update your wishlist');
    } finally {
      setIsLoading(false);
    }
  };

  const label = isSaved
    ? `Remove ${productName ?? 'this product'} from wishlist`
    : `Save ${productName ?? 'this product'} to wishlist`;

  if (withLabel) {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={isLoading}
        aria-pressed={isSaved}
        className={cn(
          'inline-flex h-11 items-center gap-2 border border-foreground px-5 text-nav font-medium uppercase transition-colors duration-base ease-soft hover:bg-foreground hover:text-background disabled:opacity-40',
          className
        )}
      >
        <Heart aria-hidden="true" className={cn('h-4 w-4', isSaved && 'fill-current')} />
        {isSaved ? 'Saved' : 'Save'}
        <span className="sr-only">{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={isLoading}
      aria-pressed={isSaved}
      aria-label={label}
      data-on-image={onImage ? '' : undefined}
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center transition-[background-color,opacity] duration-fast disabled:opacity-40',
        onImage
          ? 'bg-background/85 text-foreground backdrop-blur-[2px] hover:bg-background'
          : 'text-muted-foreground hover:text-foreground',
        className
      )}
    >
      <Heart aria-hidden="true" className={cn('h-4 w-4', isSaved && 'fill-current')} />
    </button>
  );
}
