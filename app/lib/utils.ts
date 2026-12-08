import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

import type { Product } from './types';

/**
 * tailwind-merge with the theme's own type scale (tailwind.config.js → fontSize). Without it,
 * `text-caption` and `text-muted-foreground` look like two text colours and the size is dropped.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'display',
            'h1',
            'h2',
            'h3',
            'h4',
            'body-lg',
            'body',
            'body-sm',
            'caption',
            'label',
            'nav',
            'price',
            'price-lg',
          ],
        },
      ],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Neutral artwork for products without a photograph (the path is also stored on such rows). */
export const PLACEHOLDER_IMAGE = '/sample/placeholder.webp';

export const getProductImage = (product: Product) =>
  product.imageUrl ||
  product.product_images?.find((image) => image.is_primary)?.image_url ||
  product.product_images?.[0]?.image_url ||
  PLACEHOLDER_IMAGE;
